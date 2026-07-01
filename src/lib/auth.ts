import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AuthContext = {
  userId: string;
  // Request-scoped client carrying the user's JWT, so RLS (auth.uid()) applies
  // to every query made through it.
  db: SupabaseClient;
};

function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

// Verifies the Supabase access token from the Authorization header and returns
// the user id plus an RLS-enforced client. Returns null when unauthenticated or
// when Supabase is not configured.
export async function getAuth(req: Request): Promise<AuthContext | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const token = bearerToken(req);
  if (!token) return null;

  const db = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;

  return { userId: data.user.id, db };
}
