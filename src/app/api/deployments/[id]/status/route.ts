import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { getWorkflow, listExecutions } from "@/lib/n8n";

type ConnRow = {
  base_url: string;
  api_key_ciphertext: string;
  api_key_iv: string;
  api_key_tag: string;
};

// Supabase may type a nested select as an object or a single-element array
// depending on version — normalize to one row.
function oneConn(value: unknown): ConnRow | null {
  if (!value) return null;
  const row = Array.isArray(value) ? value[0] : value;
  return (row as ConnRow) ?? null;
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const { data: dep, error } = await auth.db
    .from("deployments")
    .select(
      "id, n8n_workflow_id, connection:n8n_connections(base_url, api_key_ciphertext, api_key_iv, api_key_tag)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[deployments/status]", error);
    return NextResponse.json({ error: "Could not load deployment." }, { status: 500 });
  }
  const conn = dep ? oneConn(dep.connection) : null;
  if (!dep || !conn) {
    return NextResponse.json({ error: "Deployment not found." }, { status: 404 });
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret({
      ciphertext: conn.api_key_ciphertext,
      iv: conn.api_key_iv,
      tag: conn.api_key_tag,
    });
  } catch {
    return NextResponse.json({ unreachable: true, message: "Key decode failed." });
  }

  const n8nConn = { baseUrl: conn.base_url, apiKey };
  const wf = await getWorkflow(n8nConn, dep.n8n_workflow_id);
  const ex = await listExecutions(n8nConn, dep.n8n_workflow_id, 20);

  if (!wf.ok && !ex.ok) {
    return NextResponse.json({ unreachable: true, message: wf.message });
  }

  const recent = ex.ok ? ex.data : [];
  const counts = {
    success: recent.filter((e) => e.status === "success").length,
    error: recent.filter((e) => e.status === "error").length,
    running: recent.filter((e) => !e.finished).length,
  };
  const lastRunAt = recent[0]?.startedAt ?? null;

  return NextResponse.json({
    active: wf.ok ? wf.data.active : false,
    lastRunAt,
    counts,
    recent,
  });
}
