// Supabase Auth client. It talks ONLY to Supabase Auth (sign up, sign in, reset); every other
// request goes through lib/api.ts. Only the anon key is used here: the service-role key never
// reaches the browser (CLAUDE.md section 11). NEXT_PUBLIC_* values are inlined at build time.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Real sign-in is available only when both Supabase values were set at build time. */
export const SUPABASE_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
/** Shows the demo buttons. The backend still decides: demo-login is a 404 unless DEMO_MODE=true. */
export const DEMO_ENABLED = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

let client: SupabaseClient | null | undefined;

/** Lazy singleton; `null` when Supabase is not configured (demo-only build). */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  client = SUPABASE_ENABLED
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          flowType: "pkce",
          persistSession: true,
          autoRefreshToken: true,
          // The /auth/callback and /reset-password pages exchange the code explicitly.
          detectSessionInUrl: false,
        },
      })
    : null;
  return client;
}
