import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { col, type ConversationDoc, type MessageDoc } from "@/lib/mongo";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/conversations/[id] — the conversation's messages, in order.
export async function GET(req: Request, { params }: Ctx) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;

  try {
    const convo = await (await col<ConversationDoc>("conversations")).findOne({
      _id: id,
      userId: auth.userId,
    });
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }

    const messages = await (await col<MessageDoc>("messages"))
      .find({ conversationId: id, userId: auth.userId })
      .sort({ createdAt: 1 })
      .toArray();

    return NextResponse.json({
      conversation: { id: convo._id, title: convo.title },
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
        created_at: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[conversations/[id]:GET]", err);
    return NextResponse.json({ error: "Could not load conversation." }, { status: 500 });
  }
}

// DELETE /api/conversations/[id] — remove the conversation and its messages.
export async function DELETE(req: Request, { params }: Ctx) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await params;

  try {
    const res = await (await col<ConversationDoc>("conversations")).deleteOne({
      _id: id,
      userId: auth.userId,
    });
    if (res.deletedCount) {
      await (await col<MessageDoc>("messages")).deleteMany({
        conversationId: id,
        userId: auth.userId,
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[conversations/[id]:DELETE]", err);
    return NextResponse.json({ error: "Could not delete conversation." }, { status: 500 });
  }
}
