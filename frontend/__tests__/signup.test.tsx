import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signUp: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({ auth })) }));

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proj.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-placeholder");
  auth.signUp.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("signup page", () => {
  it("has no role field and sends only full_name as metadata", async () => {
    const { default: SignupPage } = await import("@/app/signup/page");
    render(<SignupPage />);
    expect(screen.queryByLabelText(/role/i)).toBeNull();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Pat Lee" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "pat@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "correct-horse-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(auth.signUp).toHaveBeenCalledTimes(1));
    const arg = auth.signUp.mock.calls[0][0];
    expect(arg.options.data).toEqual({ full_name: "Pat Lee" });
    expect(arg.options.emailRedirectTo).toMatch(/\/auth\/callback$/);
    expect(await screen.findByText(/Check your email/)).toBeInTheDocument();
  });

  it("rejects mismatched passwords without calling Supabase", async () => {
    const { default: SignupPage } = await import("@/app/signup/page");
    render(<SignupPage />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Pat" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "pat@example.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse-1" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "different-horse" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
    expect(auth.signUp).not.toHaveBeenCalled();
  });
});
