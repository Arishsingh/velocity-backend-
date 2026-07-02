import { NextResponse } from "next/server";

import { hasGemini } from "@/lib/gemini";
import { aiJson, resolveAnthropicKey } from "@/lib/anthropic";
import { parseModelJson } from "@/lib/parseModelJson";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

export const maxDuration = 60;

const SYSTEM = `You are Velocity's automation architect. The user describes an automation
idea they want to build in n8n. Your job is to PLAN it for them — do NOT output
workflow JSON, just guidance.

Respond with ONLY a JSON object (no markdown fences) of this exact shape:
{
  "summary": "one or two sentences restating the goal plus a quick feasibility note",
  "approaches": [
    {
      "name": "short name for this approach",
      "bestFor": "when someone should pick this approach",
      "steps": ["concrete, ordered build steps that name the actual n8n nodes/services to use"],
      "tradeoffs": "pros and cons of this approach versus the others",
      "buildPrompt": "a ready-to-paste prompt that would generate THIS specific approach as a workflow"
    }
  ],
  "videoQueries": ["search phrases that would find a good tutorial video for this"],
  "docTopics": [ { "title": "human-friendly label", "query": "what to look up in the n8n docs" } ]
}

Rules:
- Give 2 to 3 DISTINCT approaches (e.g. a simple no-code path, a scheduled/polling
  path, a webhook/event-driven path, or one using the Code node). Make them
  genuinely different, not rewordings.
- Steps must be concrete and name real n8n nodes (e.g. "Gmail Trigger", "IF",
  "HTTP Request", "Set", "Code").
- NEVER invent or output URLs. Only provide search phrases/topics — the app turns
  them into links. 2 to 4 videoQueries, 2 to 5 docTopics.
- buildPrompt (one per approach): write it as the user speaking in first person
  ("Build a workflow that..."), naming the trigger, the services/nodes, and the
  key logic of THAT approach, in 2 to 5 sentences. Self-contained and ready to paste.
- Keep everything practical and specific to n8n.`;

export async function POST(req: Request) {
  const { prompt } = await req.json();

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "Describe your workflow idea." }, { status: 400 });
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
    const text = await aiJson({ system: SYSTEM, user: prompt, maxTokens: 8000, anthropicKey });

    const data = parseModelJson<Record<string, unknown>>(text);
    if (!data || typeof data !== "object" || !Array.isArray(data.approaches)) {
      return NextResponse.json(
        { error: "The model returned an unexpected format. Try rephrasing." },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Planning failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
