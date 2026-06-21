import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const res = await fetch(
      `https://api.n8n.io/api/templates/workflows/${encodeURIComponent(id)}`,
      { headers: { accept: "application/json" }, next: { revalidate: 3600 } }
    );
    if (!res.ok) {
      return NextResponse.json(
        { error: "Could not fetch that template." },
        { status: 502 }
      );
    }
    const data = await res.json();
    const workflow = data.workflow?.workflow;
    const name = data.workflow?.name ?? "workflow";
    if (!workflow) {
      return NextResponse.json(
        { error: "That template has no workflow data." },
        { status: 404 }
      );
    }
    return NextResponse.json({ name, workflow });
  } catch {
    return NextResponse.json(
      { error: "Could not fetch that template." },
      { status: 500 }
    );
  }
}
