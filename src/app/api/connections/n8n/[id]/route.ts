import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const { error } = await auth.db.from("n8n_connections").delete().eq("id", id);
  if (error) {
    console.error("[connections/n8n/[id]:DELETE]", error);
    return NextResponse.json({ error: "Could not delete connection." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
