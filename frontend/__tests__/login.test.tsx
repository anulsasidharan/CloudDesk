import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({ auth })) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams("") }));

function setEnv({ supabase, demo }: { supabase: boolean; demo: boolean }) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabase ? "https://proj.supabase.co" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", supabase ? "anon-key-placeholder" : "");
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", demo ? "true" : "false");
}

beforeEach(() => {
  vi.resetModules();
  auth.signInWithPassword.mockReset();
  Object.defineProperty(window, "location", { value: { assign: vi.fn() }, writable: true });
});
afterEach(() => vi.unstubAllEnvs());

async function renderLogin() {
  const { default: LoginPage } = await import("@/app/login/page");
  return render(<LoginPage />);
}

describe("login page", () => {
  it("shows the password form only with the Supabase env", async () => {
    setEnv({ supabase: false, demo: true });
    const { unmount } = await renderLogin();
    expect(screen.queryByLabelText("Password")).toBeNull();
    unmount();
    vi.resetModules();
    setEnv({ supabase: true, demo: false });
    await renderLogin();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /create an account/i })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: /forgot password/i })).toHaveAttribute("href", "/forgot-password");
  });

  it("shows the demo buttons only when NEXT_PUBLIC_DEMO_MODE=true", async () => {
    setEnv({ supabase: true, demo: false });
    const { unmount } = await renderLogin();
    expect(screen.queryByText(/Sign in as Admin/)).toBeNull();
    unmount();
    vi.resetModules();
    setEnv({ supabase: true, demo: true });
    await renderLogin();
    expect(screen.getByText(/Sign in as Admin/)).toBeInTheDocument();
  });

  it("never shows the password in the error text", async () => {
    setEnv({ supabase: true, demo: false });
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    await renderLogin();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "pat@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "hunter2-secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid login credentials");
    expect(document.body.textContent).not.toContain("hunter2-secret");
    await waitFor(() => expect(auth.signInWithPassword).toHaveBeenCalledTimes(1));
  });
});
