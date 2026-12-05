"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

/** Email-confirmation landing page: trade the one-time code for a session, then enter the console. */
function Callback() {
  const code = useSearchParams().get("code");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // React strict mode runs effects twice; a code is single-use
    started.current = true;
    const supabase = getSupabase();
    if (!supabase || !code) {
      window.location.assign("/login?reason=link_invalid");
      return;
    }
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      window.location.assign(error ? "/login?reason=link_invalid" : "/dashboard");
    });
  }, [code]);

  return <p className="p-8 text-sm text-slate-500">Confirming your email...</p>;
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <Callback />
    </Suspense>
  );
}
