import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

import { getAuth } from "@/lib/auth";
import { OAUTH_PROVIDERS, getService, oauthProviderFor } from "@/lib/providers";

function appOrigin(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  return new URL(req.url).origin;
}

// POST so it carries the bearer token; sets an httpOnly state cookie that the
// (token-less) callback uses to identify the user, and returns the authorize URL.
export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { service?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const service = typeof body.service === "string" ? body.service : "";
  const def = getService(service);
  const provider = oauthProviderFor(service);
  if (!def || def.kind !== "oauth" || !provider) {
    return NextResponse.json({ error: "Not an OAuth service." }, { status: 400 });
  }

  const { data: cfg } = await auth.db
    .from("oauth_app_configs")
    .select("client_id")
    .eq("provider", provider)
    .maybeSingle();
  if (!cfg) {
    return NextResponse.json({ error: "configure first" }, { status: 400 });
  }

  const pdef = OAUTH_PROVIDERS[provider];
  const nonce = randomBytes(16).toString("hex");
  const redirectUri = `${appOrigin(req)}/api/connections/oauth/callback`;
  const scopeSeparator = provider === "slack" ? "," : " ";
  const params = new URLSearchParams({
    client_id: cfg.client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: (def.scopes ?? []).join(scopeSeparator),
    state: nonce,
    ...(pdef.extra ?? {}),
  });
  const authorizeUrl = `${pdef.authorizeUrl}?${params.toString()}`;

  const res = NextResponse.json({ authorizeUrl });
  res.cookies.set(
    "velocity_oauth",
    Buffer.from(
      JSON.stringify({ nonce, service, userId: auth.userId, provider }),
    ).toString("base64"),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    },
  );
  return res;
}
