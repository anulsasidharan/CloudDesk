"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ApiError, api, getAccessToken, redirectToLogin, signOutEverywhere } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import type { User } from "@/lib/types";

interface AuthValue {
  user: User;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

async function logoutAndRedirect(): Promise<void> {
  await signOutEverywhere();
  redirectToLogin("signed_out");
}

/** Guards every console page: no session or a rejected token means back to /login. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAccessToken().then((token) => {
      if (cancelled) return;
      if (!token) {
        redirectToLogin("signin");
        return;
      }
      api
        .me()
        .then((me) => !cancelled && setUser(me))
        .catch((err) => {
          // A 401 already redirected. 403/409 mean the account itself cannot be used.
          if (err instanceof ApiError && (err.status === 403 || err.status === 409)) setBlocked(err.detail);
        });
    });

    const { data } = getSupabase()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") redirectToLogin("signed_out");
    }) ?? { data: null };
    return () => {
      cancelled = true;
      data?.subscription.unsubscribe();
    };
  }, []);

  if (blocked) {
    return (
      <div role="alert" className="mx-auto mt-24 max-w-md rounded-lg border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <p>{blocked}</p>
        <button className="mt-3 underline" onClick={() => void logoutAndRedirect()}>
          Sign out
        </button>
      </div>
    );
  }
  if (!user) return <p className="p-8 text-sm text-slate-500">Loading...</p>;

  return <AuthContext.Provider value={{ user, logout: () => void logoutAndRedirect() }}>{children}</AuthContext.Provider>;
}
