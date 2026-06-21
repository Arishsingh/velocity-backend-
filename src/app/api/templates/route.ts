import { NextResponse } from "next/server";

export const revalidate = 3600;

type N8nTemplate = {
  id: number;
  name: string;
  totalViews?: number;
  user?: { username?: string };
  nodes?: { name?: string }[];
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const page = url.searchParams.get("page") ?? "1";
  const q = url.searchParams.get("q")?.trim();

  const upstream = `https://api.n8n.io/api/templates/search?page=${page}&rows=24${
    q ? `&search=${encodeURIComponent(q)}` : ""
  }`;

  try {
    const res = await fetch(upstream, {
      headers: { accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: "Could not reach the n8n template library." },
        { status: 502 }
      );
    }
    const data = await res.json();
    const list: N8nTemplate[] = data.workflows ?? [];
    const workflows = list.map((w) => ({
      id: w.id,
      name: w.name,
      views: w.totalViews ?? 0,
      author: w.user?.username ?? "n8n",
      nodes: (w.nodes ?? [])
        .map((n) => (n.name ?? "").split(".").pop() ?? "")
        .filter(Boolean),
    }));
    return NextResponse.json({ workflows });
  } catch {
    return NextResponse.json(
      { error: "Could not load templates." },
      { status: 500 }
    );
  }
}
