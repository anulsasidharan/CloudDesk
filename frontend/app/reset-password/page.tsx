"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/Button";

const MIN_PASSWORD_LENGTH = 8;
const INPUT = "mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm";

function ResetForm() {
  const code = useSearchParams().get("code");
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return; // a recovery code is single-use
    started.current = true;
    const supabase = getSupabase();
    if (!supabase || !code) {
      window.location.assign("/login?reason=link_invalid");
      return;
    }
    supabase.auth.exchangeCodeForSession(code).then(({ error: authError }) => {
      if (authError) window.location.assign("/login?reason=link_invalid");
      else setReady(true);
    });
  }, [code]);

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
    const { error: authError } = await supabase.auth.updateUser({ password });
    if (authError) {
      setBusy(false);
      setError(authError.message || "Could not update the password");
      return;
    }
    await supabase.auth.signOut();
    window.location.assign("/login?reason=password_updated");
  }

  if (!ready) return <p className="p-8 text-sm text-slate-500">Checking your reset link...</p>;
  return (
    <div className="mx-auto mt-24 max-w-md rounded-lg border border-slate-200 bg-white p-8">
      <h1 className="text-xl font-bold text-brand">Choose a new password</h1>
      <form onSubmit={submit} className="mt-6 space-y-3">
        {error && (
          <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">
            {error}
          </p>
        )}
        <label className="block text-sm text-slate-700">
          New password
          <input type="password" required autoComplete="new-password" className={INPUT} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="block text-sm text-slate-700">
          Confirm new password
          <input type="password" required autoComplete="new-password" className={INPUT} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        <Button type="submit" className="w-full" disabled={busy}>
          Update password
        </Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}
