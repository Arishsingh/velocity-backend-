import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { OAUTH_PROVIDERS, type OAuthProvider } from "@/lib/providers";

function appOrigin(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  return new URL(req.url).origin;
}

// The provider redirects here (a token-less top-level GET). The user is
// identified by the httpOnly state cookie the start route set.
export async function GET(req: Request) {
  const origin = appOrigin(req);
  function done(q: string) {
    const res = NextResponse.redirect(`${origin}/dashboard/connections?${q}`);
    res.cookies.set("velocity_oauth", "", { path: "/", maxAge: 0 });
    return res;
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const raw = (await cookies()).get("velocity_oauth")?.value;
  if (!code || !state || !raw) return done("error=state");

  let parsed: {
    nonce: string;
    service: string;
    userId: string;
    provider: OAuthProvider;
  };
  try {
    parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  } catch {
    return done("error=state");
  }
  if (parsed.nonce !== state) return done("error=state");

  const admin = getSupabaseAdmin();
  if (!admin) return done("error=server");

  const { data: cfg } = await admin
    .from("oauth_app_configs")
    .select("client_id, client_secret_ciphertext, client_secret_iv, client_secret_tag")
    .eq("user_id", parsed.userId)
    .eq("provider", parsed.provider)
    .maybeSingle();
  if (!cfg) return done("error=config");

  let clientSecret: string;
  try {
    clientSecret = decryptSecret({
      ciphertext: cfg.client_secret_ciphertext,
      iv: cfg.client_secret_iv,
      tag: cfg.client_secret_tag,
    });
  } catch {
    return done("error=server");
  }

  const pdef = OAUTH_PROVIDERS[parsed.provider];
  const redirectUri = `${origin}/api/connections/oauth/callback`;

  let tokenJson: Record<string, unknown>;
  try {
    const tokenRes = await fetch(pdef.tokenUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: cfg.client_id,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }).toString(),
    });
    tokenJson = await tokenRes.json();
    if (!tokenRes.ok || tokenJson.ok === false || tokenJson.error) {
      return done(`error=${encodeURIComponent(String(tokenJson.error ?? "token"))}`);
    }
  } catch {
    return done("error=token");
  }

  let enc;
  try {
    enc = encryptSecret(JSON.stringify(tokenJson));
  } catch {
    return done("error=server");
  }

  const { error } = await admin.from("service_connections").upsert(
    {
      user_id: parsed.userId,
      service: parsed.service,
      kind: "oauth",
      secret_ciphertext: enc.ciphertext,
      secret_iv: enc.iv,
      secret_tag: enc.tag,
      meta: { scope: tokenJson.scope ?? "" },
      status: "connected",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,service" },
  );
  if (error) {
    console.error("[oauth/callback: upsert]", error);
    return done("error=store");
  }

  return done(`connected=${encodeURIComponent(parsed.service)}`);
}
