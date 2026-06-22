import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { createWorkflow, setActive, editorUrl } from "@/lib/n8n";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: {
    connectionId?: unknown;
    workflow?: unknown;
    name?: unknown;
    activate?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const connectionId = typeof body.connectionId === "string" ? body.connectionId : "";
  const workflow =
    body.workflow && typeof body.workflow === "object"
      ? (body.workflow as Record<string, unknown>)
      : null;
  const activate = body.activate === true;
  if (!connectionId || !workflow) {
    return NextResponse.json(
      { error: "connectionId and workflow are required." },
      { status: 400 },
    );
  }

  const { data: conn, error: connErr } = await auth.db
    .from("n8n_connections")
    .select("id, base_url, api_key_ciphertext, api_key_iv, api_key_tag")
    .eq("id", connectionId)
    .maybeSingle();
  if (connErr) {
    console.error("[deploy: load connection]", connErr);
    return NextResponse.json({ error: "Could not load connection." }, { status: 500 });
  }
  if (!conn) {
    return NextResponse.json({ error: "Connection not found." }, { status: 404 });
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret({
      ciphertext: conn.api_key_ciphertext,
      iv: conn.api_key_iv,
      tag: conn.api_key_tag,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not decrypt the stored API key." },
      { status: 500 },
    );
  }

  const n8nConn = { baseUrl: conn.base_url, apiKey };
  const created = await createWorkflow(n8nConn, workflow);
  if (!created.ok) {
    return NextResponse.json({ error: created.message }, { status: 502 });
  }

  let activated = false;
  let activationError: string | undefined;
  if (activate) {
    const act = await setActive(n8nConn, created.data.id, true);
    activated = act.ok;
    if (!act.ok) activationError = act.message;
  }

  const name =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : created.data.name || "Velocity workflow";

  const { data: dep, error: depErr } = await auth.db
    .from("deployments")
    .insert({
      user_id: auth.userId,
      connection_id: connectionId,
      n8n_workflow_id: created.data.id,
      name,
      active: activated,
    })
    .select("id")
    .single();
  if (depErr || !dep) {
    console.error("[deploy: insert]", depErr);
    // The workflow exists in n8n; report partial success with the link.
    return NextResponse.json(
      {
        error: "Deployed to n8n but could not record it.",
        n8nWorkflowId: created.data.id,
        editorUrl: editorUrl(conn.base_url, created.data.id),
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    deploymentId: dep.id,
    n8nWorkflowId: created.data.id,
    editorUrl: editorUrl(conn.base_url, created.data.id),
    activated,
    activationError,
  });
}
