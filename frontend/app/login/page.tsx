"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ApiError, NetworkError, api, setToken } from "@/lib/api";
import { DEMO_ENABLED, SUPABASE_ENABLED, getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/Button";

const DEMO_USERS = [
  { email: "sam.agent@clouddesk.demo", label: "Sign in as Agent (Sam)", note: "can run, approve, reply" },
  { email: "vic.viewer@clouddesk.demo", label: "Sign in as Viewer (Vic)", note: "read-only" },
  { email: "admin@clouddesk.demo", label: "Sign in as Admin", note: "everything, plus settings" },
];

const REASONS: Record<string, string> = {
  expired: "Your session expired. Please sign in again.",
  signin: "Please sign in to continue.",
  signed_out: "You have been signed out.",
  confirm_email: "Check your email to confirm your account, then sign in.",
  password_updated: "Your password was updated. Please sign in.",
  link_invalid: "That link is invalid or has expired. Please try again.",
};

const INPUT = "mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm";

function LoginForm() {
  const reason = useSearchParams().get("reason");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function signInDemo(demoEmail: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await api.login({ email: demoEmail });
      setToken(res.access_token);
      window.location.assign("/dashboard");
    } catch (err) {
      setBusy(false);
      if (err instanceof NetworkError) setError("Cannot reach the API. Is the backend running on port 8000?");
      else if (err instanceof ApiError) setError(err.detail);
      else setError("Sign-in failed");
    }
  }

  async function signInWithPassword(event: FormEvent) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) {
      setBusy(false);
      // Never echo the password; Supabase messages do not contain it.
      setError(authError.message || "Sign-in failed");
      return;
    }
    window.location.assign("/dashboard");
  }

  return (
    <div className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8">
      <h1 className="text-xl font-bold text-brand">CloudDesk</h1>
      <p className="mt-1 text-sm text-slate-500">Support console</p>
      {reason && REASONS[reason] && (
        <p role="status" className="mt-4 rounded bg-amber-50 p-2 text-sm text-amber-800">
          {REASONS[reason]}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded bg-red-50 p-2 text-sm text-red-800">
          {error}
        </p>
      )}

      {SUPABASE_ENABLED && (
        <form onSubmit={signInWithPassword} className="mt-6 space-y-3">
          <label className="block text-sm text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              className={INPUT}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-700">
            Password
            <input
              type="password"
              required
              autoComplete="current-password"
              className={INPUT}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <Button type="submit" className="w-full" disabled={busy}>
            Sign in
          </Button>
          <p className="flex justify-between text-xs text-slate-500">
            <Link href="/signup" className="underline">
              Create an account
            </Link>
            <Link href="/forgot-password" className="underline">
              Forgot password?
            </Link>
          </p>
        </form>
      )}

      {DEMO_ENABLED && (
        <div className={SUPABASE_ENABLED ? "mt-6 space-y-3 border-t border-slate-200 pt-6" : "mt-6 space-y-3"}>
          <p className="text-sm text-slate-500">Demo mode: pick a user.</p>
          {DEMO_USERS.map((u) => (
            <div key={u.email}>
              <Button className="w-full" disabled={busy} onClick={() => signInDemo(u.email)}>
                {u.label}
              </Button>
              <p className="mt-1 text-center text-xs text-slate-500">{u.note}</p>
            </div>
          ))}
        </div>
      )}

      {!SUPABASE_ENABLED && !DEMO_ENABLED && (
        <p className="mt-6 text-sm text-slate-600">Sign-in is not configured for this build.</p>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
