"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Safety net for OAuth logins: if Supabase's redirect allowlist rejects the
// requested redirectTo, the callback falls back to the Site URL and lands on
// "/" with the session tokens in the URL hash. Detect that and finish the
// journey to the dashboard (supabase-js has already picked the session up via
// detectSessionInUrl by the time this runs).
export default function OAuthRedirect() {
  const router = useRouter();

  useEffect(() => {
    const hash = window.location.hash;
    if (/access_token=|refresh_token=|type=recovery/.test(hash)) {
      router.replace("/dashboard");
    }
  }, [router]);

  return null;
}
