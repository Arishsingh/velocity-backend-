import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { getService } from "@/lib/providers";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const [services, oauth] = await Promise.all([
    auth.db.from("service_connections").select("service, kind, status, meta"),
    auth.db.from("oauth_app_configs").select("provider"),
  ]);

  if (services.error) {
    console.error("[connections/services:GET]", services.error);
    return NextResponse.json({ error: "Could not load connections." }, { status: 500 });
  }

  return NextResponse.json({
    services: services.data ?? [],
    oauthConfigured: (oauth.data ?? []).map((r) => r.provider),
  });
}

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { service?: unknown; secret?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const serviceId = typeof body.service === "string" ? body.service : "";
  const secret = typeof body.secret === "string" ? body.secret.trim() : "";
  const def = getService(serviceId);

  if (!def || (def.kind !== "api_key" && def.kind !== "connection_string")) {
    return NextResponse.json(
      { error: "This service does not take a pasted secret." },
      { status: 400 },
    );
  }
  if (!secret) {
    return NextResponse.json({ error: "A value is required." }, { status: 400 });
  }

  let enc;
  try {
    enc = encryptSecret(secret);
  } catch {
    return NextResponse.json(
      { error: "Server key storage is not configured (ENCRYPTION_KEY)." },
      { status: 500 },
    );
  }

  const { error } = await auth.db.from("service_connections").upsert(
    {
      user_id: auth.userId,
      service: def.id,
      kind: def.kind,
      secret_ciphertext: enc.ciphertext,
      secret_iv: enc.iv,
      secret_tag: enc.tag,
      meta: {},
      status: "connected",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,service" },
  );

  if (error) {
    console.error("[connections/services:POST]", error);
    return NextResponse.json({ error: "Could not save the connection." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
