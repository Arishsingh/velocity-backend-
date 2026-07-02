import { NextResponse } from "next/server";

import { hasGemini } from "@/lib/gemini";
import { aiJson, resolveAnthropicKey } from "@/lib/anthropic";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

export const maxDuration = 60;

const SYSTEM = `You are Velocity's error doctor. A user pastes a failed n8n execution
log or error message. Explain, in plain English, what went wrong and how to fix it.

Respond with ONLY a JSON object (no markdown fences) of this shape:
{
  "cause": "1-2 sentence plain-English explanation of what broke",
  "fix": "Clear, numbered or short steps to fix it",
  "patch": "An optional concrete config/code change that would resolve it, or null"
}`;

export async function POST(req: Request) {
  const { errorLog } = await req.json();

  if (!errorLog || typeof errorLog !== "string") {
    return NextResponse.json({ error: "Paste an error to explain." }, { status: 400 });
  }

  // BYOK: user's own Anthropic key → Claude, no app rate limit.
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
    const limit = await checkRateLimit(`ip:${clientIp(req)}`);
    if (!limit.ok) {
      return NextResponse.json({ error: limit.message }, { status: 429 });
    }
  }

  try {
    const text = await aiJson({ system: SYSTEM, user: errorLog, maxTokens: 2000, anthropicKey });

    let data;
    try {
      data = JSON.parse(extractJson(text));
    } catch {
      data = { cause: text, fix: "", patch: null };
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Explanation failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
