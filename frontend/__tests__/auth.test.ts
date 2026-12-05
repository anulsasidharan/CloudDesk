import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({ auth })) }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setEnv(supabase: boolean) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabase ? "https://proj.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", supabase ? "anon-key-placeholder" : "");
}

let assign: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.resetModules();
  auth.getSession.mockReset();
  auth.refreshSession.mockReset();
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  window.localStorage.clear();
  assign = vi.fn();
  Object.defineProperty(window, "location", { value: { assign }, writable: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getSupabase", () => {
  it("is null without the Supabase env, so the build is demo-only", async () => {
    setEnv(false);
    const mod = await import("@/lib/supabase");
    expect(mod.SUPABASE_ENABLED).toBe(false);
    expect(mod.getSupabase()).toBeNull();
  });

  it("is a lazy singleton when configured", async () => {
    setEnv(true);
    const mod = await import("@/lib/supabase");
    expect(mod.getSupabase()).not.toBeNull();
    expect(mod.getSupabase()).toBe(mod.getSupabase());
  });

  it("DEMO_ENABLED is true only for NEXT_PUBLIC_DEMO_MODE=true", async () => {
    setEnv(false);
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");
    expect((await import("@/lib/supabase")).DEMO_ENABLED).toBe(false);
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "true");
    expect((await import("@/lib/supabase")).DEMO_ENABLED).toBe(true);
  });
});

describe("getAccessToken", () => {
  it("prefers the demo token, else the Supabase session token", async () => {
    setEnv(true);
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "sb-token" } } });
    const api = await import("@/lib/api");
    expect(await api.getAccessToken()).toBe("sb-token");
    window.localStorage.setItem(api.TOKEN_KEY, "demo-token");
    expect(await api.getAccessToken()).toBe("demo-token");
  });

  it("is null when signed out", async () => {
    setEnv(true);
    auth.getSession.mockResolvedValue({ data: { session: null } });
    expect(await (await import("@/lib/api")).getAccessToken()).toBeNull();
  });
});

describe("request in Supabase mode", () => {
  it("a 401 refreshes the session once and retries once", async () => {
    setEnv(true);
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "old" } } });
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: "new" } } });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(401, { detail: "expired" }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const { request } = await import("@/lib/api");
    await expect(request("/api/v1/auth/me")).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer old");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer new");
    expect(assign).not.toHaveBeenCalled();
  });

  it("a second 401 signs out and redirects to /login?reason=expired", async () => {
    setEnv(true);
    auth.getSession.mockResolvedValue({ data: { session: { access_token: "old" } } });
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: "new" } } });
    const fetchMock = vi.fn().mockResolvedValue(json(401, { detail: "nope" }));
    vi.stubGlobal("fetch", fetchMock);
    const { request, ApiError } = await import("@/lib/api");
    await expect(request("/api/v1/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(auth.signOut).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith("/login?reason=expired");
  });

  it("a demo token is never refreshed", async () => {
    setEnv(true);
    const api = await import("@/lib/api");
    window.localStorage.setItem(api.TOKEN_KEY, "demo");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(401, { detail: "bad" })));
    await expect(api.request("/x")).rejects.toBeInstanceOf(api.ApiError);
    expect(auth.refreshSession).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(api.TOKEN_KEY)).toBeNull();
  });
});
