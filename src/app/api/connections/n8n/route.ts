import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { normalizeBaseUrl, verify } from "@/lib/n8n";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data, error } = await auth.db
    .from("n8n_connections")
    .select("id, name, base_url, status")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[connections/n8n:GET]", error);
    return NextResponse.json({ error: "Could not load connections." }, { status: 500 });
  }
  return NextResponse.json({ connections: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { name?: unknown; baseUrl?: unknown; apiKey?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  let baseUrl = "";
  try {
    baseUrl = normalizeBaseUrl(typeof body.baseUrl === "string" ? body.baseUrl : "");
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid URL." },
      { status: 400 },
    );
  }
  if (!name || !apiKey) {
    return NextResponse.json({ error: "Name and API key are required." }, { status: 400 });
  }

  const check = await verify({ baseUrl, apiKey });
  if (!check.ok) {
    return NextResponse.json({ error: check.message }, { status: 400 });
  }

  let enc;
  try {
    enc = encryptSecret(apiKey);
  } catch {
    return NextResponse.json(
      { error: "Server key storage is not configured (ENCRYPTION_KEY)." },
      { status: 500 },
    );
  }

  const { data, error } = await auth.db
    .from("n8n_connections")
    .insert({
      user_id: auth.userId,
      name,
      base_url: baseUrl,
      api_key_ciphertext: enc.ciphertext,
      api_key_iv: enc.iv,
      api_key_tag: enc.tag,
      status: "verified",
    })
    .select("id, name, base_url, status")
    .single();

  if (error || !data) {
    console.error("[connections/n8n:POST]", error);
    return NextResponse.json({ error: "Could not save connection." }, { status: 500 });
  }
  return NextResponse.json({ connection: data }, { status: 201 });
}
