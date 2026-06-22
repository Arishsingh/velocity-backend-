import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data, error } = await auth.db
    .from("deployments")
    .select(
      "id, name, n8n_workflow_id, active, deployed_at, connection:n8n_connections(id, name, base_url)",
    )
    .order("deployed_at", { ascending: false });

  if (error) {
    console.error("[deployments:GET]", error);
    return NextResponse.json({ error: "Could not load deployments." }, { status: 500 });
  }
  return NextResponse.json({ deployments: data ?? [] });
}
