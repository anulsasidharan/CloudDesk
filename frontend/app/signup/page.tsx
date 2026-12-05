"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { SITE_URL } from "@/lib/site";
import { SUPABASE_ENABLED, getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/Button";

const INPUT = "mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm";
const MIN_PASSWORD_LENGTH = 8;

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`);
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    // No role is sent: every new account is a viewer until an admin changes it.
    const { error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${SITE_URL}/auth/callback`, data: { full_name: fullName.trim() } },
    });
    setBusy(false);
    if (authError) setError(authError.message || "Sign-up failed");
    else setSent(true);
  }

  return (
    <div className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8">
      <h1 className="text-xl font-bold text-brand">Create your CloudDesk account</h1>
      {!SUPABASE_ENABLED ? (
        <p className="mt-4 text-sm text-slate-600">Sign-up is not configured for this build.</p>
      ) : sent ? (
        <p role="status" className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">
          Check your email. We sent a confirmation link to finish creating your account. New accounts start as
          read-only until an admin grants more access.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          {error && (
            <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">
              {error}
            </p>
          )}
          <label className="block text-sm text-slate-700">
            Full name
            <input required autoComplete="name" className={INPUT} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label className="block text-sm text-slate-700">
            Email
            <input type="email" required autoComplete="email" className={INPUT} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-sm text-slate-700">
            Password
            <input type="password" required autoComplete="new-password" className={INPUT} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="block text-sm text-slate-700">
            Confirm password
            <input type="password" required autoComplete="new-password" className={INPUT} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <Button type="submit" className="w-full" disabled={busy}>
            Create account
          </Button>
        </form>
      )}
      <p className="mt-4 text-xs text-slate-500">
        Already have an account?{" "}
        <Link href="/login" className="underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
