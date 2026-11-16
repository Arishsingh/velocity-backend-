import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

import { getAuth } from "@/lib/auth";
import { col, ensureIndexes, type ConversationDoc } from "@/lib/mongo";

// GET /api/conversations — list the user's conversations, newest first.
export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    await ensureIndexes();
    const rows = await (await col<ConversationDoc>("conversations"))
      .find({ userId: auth.userId })
      .sort({ updatedAt: -1 })
      .toArray();

    return NextResponse.json({
      conversations: rows.map((c) => ({
        id: c._id,
        title: c.title,
        created_at: c.createdAt.toISOString(),
        updated_at: c.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error("[conversations:GET]", err);
    return NextResponse.json({ error: "Could not load conversations." }, { status: 500 });
  }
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

  try {
    await ensureIndexes();
    const now = new Date();
    const doc: ConversationDoc = {
      _id: randomUUID(),
      userId: auth.userId,
      title,
      createdAt: now,
      updatedAt: now,
    };
    await (await col<ConversationDoc>("conversations")).insertOne(doc);
    return NextResponse.json(
      {
        conversation: {
          id: doc._id,
          title: doc.title,
          updated_at: now.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[conversations:POST]", err);
    return NextResponse.json({ error: "Could not create conversation." }, { status: 500 });
  }
}
