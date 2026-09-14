// Local-only, no-verification login used ONLY when Supabase isn't configured
// (no NEXT_PUBLIC_SUPABASE_* env vars set). Lets you reach the dashboard with
// just an email address — no password, no verification, no server call.
//
// This is NOT real authentication: anyone can type any email. It exists
// purely so the dashboard is reachable during local setup before Supabase
// keys are wired up. The moment Supabase is configured, getSupabase() stops
// returning null and the real auth flow (Google OAuth) takes over instead —
// this path is never consulted. API routes are unaffected: they call
// src/lib/auth.ts, which requires a genuine Supabase session, so AI/data
// routes keep returning 401 in this mode.

const KEY = "velocity_dev_email";

export function getDevEmail(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setDevEmail(email: string) {
  try {
    if (typeof window === "undefined") return;
    localStorage.setItem(KEY, email.trim());
  } catch {
    // ignore storage errors
  }
}

export function clearDevEmail() {
  try {
    if (typeof window === "undefined") return;
    localStorage.removeItem(KEY);
  } catch {
    // ignore storage errors
  }
}
