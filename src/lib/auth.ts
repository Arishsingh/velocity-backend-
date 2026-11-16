import { readCookie, SESSION_COOKIE, verifySession } from "@/lib/session";

export type AuthContext = {
  userId: string;
  email: string;
};

// Reads the signed session cookie and returns the user, or null when the
// request is unauthenticated (or AUTH_SECRET is not configured).
export async function getAuth(req: Request): Promise<AuthContext | null> {
  return verifySession(readCookie(req, SESSION_COOKIE));
}
