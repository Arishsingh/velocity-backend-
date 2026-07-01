import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

// GET /api/conversations — list the user's conversations, newest first.
export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { data, error } = await auth.db
    .from("conversations")
    .select("id, title, created_at, updated_at")
    .eq("user_id", auth.userId)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("[conversations:GET]", error);
    return NextResponse.json({ error: "Could not load conversations." }, { status: 500 });
  }

  return NextResponse.json({ conversations: data ?? [] });
}

// POST /api/conversations — create a conversation; body { title? }.
export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let title = "New chat";
  try {
    const body = await req.json();
    if (typeof body?.title === "string" && body.title.trim()) {
      title = body.title.trim().slice(0, 80);
    }
  } catch {
    // no/invalid body — keep the default title
  }

  const { data, error } = await auth.db
    .from("conversations")
    .insert({ user_id: auth.userId, title })
    .select("id, title, updated_at")
    .single();

  if (error || !data) {
    console.error("[conversations:POST]", error);
    return NextResponse.json({ error: "Could not create conversation." }, { status: 500 });
  }

  return NextResponse.json({ conversation: data }, { status: 201 });
}
