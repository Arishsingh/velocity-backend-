import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ service: string }> },
) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { service } = await params;
  const { error } = await auth.db
    .from("service_connections")
    .delete()
    .eq("service", service);

  if (error) {
    console.error("[connections/services/[service]:DELETE]", error);
    return NextResponse.json({ error: "Could not disconnect." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
