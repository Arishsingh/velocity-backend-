import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { OAUTH_PROVIDERS } from "@/lib/providers";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data, error } = await auth.db
    .from("oauth_app_configs")
    .select("provider, client_id");

  if (error) {
    console.error("[oauth-config:GET]", error);
    return NextResponse.json({ error: "Could not load OAuth configs." }, { status: 500 });
  }
  return NextResponse.json({ configured: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { provider?: unknown; clientId?: unknown; clientSecret?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const provider = typeof body.provider === "string" ? body.provider : "";
  const clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
  const clientSecret =
    typeof body.clientSecret === "string" ? body.clientSecret.trim() : "";

  if (!(provider in OAUTH_PROVIDERS)) {
    return NextResponse.json({ error: "Unknown OAuth provider." }, { status: 400 });
  }
  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Client ID and Client Secret are required." },
      { status: 400 },
    );
  }

  let enc;
  try {
    enc = encryptSecret(clientSecret);
  } catch {
    return NextResponse.json(
      { error: "Server key storage is not configured (ENCRYPTION_KEY)." },
      { status: 500 },
    );
  }

  const { error } = await auth.db.from("oauth_app_configs").upsert(
    {
      user_id: auth.userId,
      provider,
      client_id: clientId,
      client_secret_ciphertext: enc.ciphertext,
      client_secret_iv: enc.iv,
      client_secret_tag: enc.tag,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,provider" },
  );

  if (error) {
    console.error("[oauth-config:POST]", error);
    return NextResponse.json({ error: "Could not save OAuth config." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
