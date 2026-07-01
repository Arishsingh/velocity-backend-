import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/conversations/[id] — the conversation's messages, in order.
export async function GET(req: Request, { params }: Ctx) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;

  // RLS scopes this to the caller; an unknown/foreign id returns no rows.
  const { data: convo, error: convoError } = await auth.db
    .from("conversations")
    .select("id, title")
    .eq("id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  if (convoError) {
    console.error("[conversations/[id]:GET]", convoError);
    return NextResponse.json({ error: "Could not load conversation." }, { status: 500 });
  }
  if (!convo) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }

  const { data: messages, error: msgError } = await auth.db
    .from("messages")
    .select("role, content, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });

  if (msgError) {
    console.error("[conversations/[id]:GET messages]", msgError);
    return NextResponse.json({ error: "Could not load messages." }, { status: 500 });
  }

  return NextResponse.json({ conversation: convo, messages: messages ?? [] });
}

// DELETE /api/conversations/[id] — remove the conversation (messages cascade).
export async function DELETE(req: Request, { params }: Ctx) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;

  const { error } = await auth.db
    .from("conversations")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.userId);
  if (error) {
    console.error("[conversations/[id]:DELETE]", error);
    return NextResponse.json({ error: "Could not delete conversation." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
