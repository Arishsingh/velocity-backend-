import { NextResponse } from "next/server";

import { geminiChat, hasGemini, type ChatMessage } from "@/lib/gemini";
import { resolveAnthropicKey, claudeChat } from "@/lib/anthropic";
import {
  GEMINI_LIMIT_MESSAGE,
  geminiQuotaExceeded,
  recordGeminiWorkflow,
} from "@/lib/geminiQuota";
import { extractWorkflowJsonFromContent } from "@/lib/extractWorkflow";
import { randomUUID } from "crypto";

import { getAuth } from "@/lib/auth";
import { col, type ConversationDoc, type MessageDoc } from "@/lib/mongo";
import { checkRateLimit } from "@/lib/rateLimit";
import { CHAT_SYSTEM } from "@/lib/n8nPrompt";
import {
  getCachedTurns,
  primeCache,
  appendTurns,
  turnsToChatMessages,
  MAX_TURNS,
  type Turn,
} from "@/lib/chatCache";

export const maxDuration = 60;

const SYSTEM: ChatMessage = { role: "system", content: CHAT_SYSTEM };

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { conversationId?: unknown; content?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const conversationId =
    typeof body.conversationId === "string" ? body.conversationId : "";
  const content =
    typeof body.content === "string" ? body.content.trim() : "";

  if (!conversationId) {
    return NextResponse.json({ error: "conversationId is required." }, { status: 400 });
  }
  if (!content) {
    return NextResponse.json({ error: "content is required." }, { status: 400 });
  }

  // Provider selection: the user's own Anthropic key (BYOK, from the
  // x-anthropic-key header) routes to Claude with no free-tier cap and no app
  // rate limit (their own Anthropic account limits apply). Without a key we
  // fall back to the built-in Gemini, limited to a few free workflow
  // generations per account.
  const { key: anthropicKey, error: keyError } = resolveAnthropicKey(req);
  if (keyError) {
    return NextResponse.json({ error: keyError }, { status: 400 });
  }

  if (!anthropicKey) {
    if (!hasGemini()) {
      return NextResponse.json(
        { error: "AI isn't configured yet. Add GEMINI_API_KEY to .env.local." },
        { status: 500 }
      );
    }
    if (await geminiQuotaExceeded(auth.userId)) {
      return NextResponse.json({ error: GEMINI_LIMIT_MESSAGE }, { status: 429 });
    }
    const limit = await checkRateLimit(`user:${auth.userId}`);
    if (!limit.ok) {
      return NextResponse.json({ error: limit.message }, { status: 429 });
    }
  }

  // Ownership check: unknown/foreign conversation → not found.
  let convos, msgs;
  try {
    convos = await col<ConversationDoc>("conversations");
    msgs = await col<MessageDoc>("messages");
    const convo = await convos.findOne({ _id: conversationId, userId: auth.userId });
    if (!convo) {
      return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    }
  } catch (err) {
    console.error("[chat: ownership]", err);
    return NextResponse.json({ error: "Could not load conversation." }, { status: 500 });
  }

  // Prior history: Redis cache, falling back to MongoDB (and repriming).
  // Fetch the most recent MAX_TURNS, then restore chronological order.
  let history = await getCachedTurns(conversationId);
  if (history === null) {
    const rows = await msgs
      .find({ conversationId, userId: auth.userId })
      .sort({ createdAt: -1 })
      .limit(MAX_TURNS)
      .toArray();
    history = rows
      .map((r) => ({ role: r.role, content: r.content }) as Turn)
      .reverse();
    await primeCache(conversationId, history);
  }

  const userTurn: Turn = { role: "user", content };

  let reply: string;
  try {
    const chatMessages: ChatMessage[] = [
      SYSTEM,
      ...turnsToChatMessages(history),
      { role: "user", content },
    ];
    reply = anthropicKey
      ? await claudeChat(chatMessages, 16000, anthropicKey)
      : await geminiChat(chatMessages, 16000);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Chat failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }

  // A free (Gemini) reply that contains an importable workflow consumes one
  // of the user's free generations.
  if (!anthropicKey && extractWorkflowJsonFromContent(reply)) {
    await recordGeminiWorkflow(auth.userId);
  }

  const assistantTurn: Turn = { role: "assistant", content: reply };

  // Persist both turns (source of truth) before updating the cache.
  try {
    const now = Date.now();
    await msgs.insertMany([
      {
        _id: randomUUID(),
        conversationId,
        userId: auth.userId,
        role: "user",
        content: userTurn.content,
        createdAt: new Date(now),
      },
      {
        _id: randomUUID(),
        conversationId,
        userId: auth.userId,
        role: "assistant",
        content: assistantTurn.content,
        createdAt: new Date(now + 1),
      },
    ]);
    await convos.updateOne(
      { _id: conversationId, userId: auth.userId },
      { $set: { updatedAt: new Date() } }
    );
  } catch (err) {
    // The reply was generated; surface it but report the persistence failure.
    console.error("[chat: insert]", err);
    return NextResponse.json(
      { error: "Could not save the conversation." },
      { status: 500 }
    );
  }

  await appendTurns(conversationId, [userTurn, assistantTurn]);

  return NextResponse.json({ reply });
}
