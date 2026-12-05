"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { SITE_URL } from "@/lib/site";
import { SUPABASE_ENABLED, getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${SITE_URL}/reset-password`,
    });
    setBusy(false);
    if (authError) setError(authError.message || "Could not send the reset email");
    else setSent(true); // same message whether or not the account exists
  }

  return (
    <div className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8">
      <h1 className="text-xl font-bold text-brand">Reset your password</h1>
      {!SUPABASE_ENABLED ? (
        <p className="mt-4 text-sm text-slate-600">Password reset is not configured for this build.</p>
      ) : sent ? (
        <p role="status" className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">
          If an account exists for that email, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          {error && (
            <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">
              {error}
            </p>
          )}
          <label className="block text-sm text-slate-700">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <Button type="submit" className="w-full" disabled={busy}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-4 text-xs text-slate-500">
        <Link href="/login" className="underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
