import { NextResponse } from "next/server";

import { geminiJson, hasGemini } from "@/lib/gemini";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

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
      "tradeoffs": "pros and cons of this approach versus the others"
    }
  ],
  "videoQueries": ["search phrases that would find a good tutorial video for this"],
  "docTopics": [ { "title": "human-friendly label", "query": "what to look up in the n8n docs" } ],
  "buildPrompt": "a single, detailed natural-language prompt the user can paste into a workflow builder to generate this automation end to end"
}

Rules:
- Give 2 to 3 DISTINCT approaches (e.g. a simple no-code path, a scheduled/polling
  path, a webhook/event-driven path, or one using the Code node). Make them
  genuinely different, not rewordings.
- Steps must be concrete and name real n8n nodes (e.g. "Gmail Trigger", "IF",
  "HTTP Request", "Set", "Code").
- NEVER invent or output URLs. Only provide search phrases/topics — the app turns
  them into links. 2 to 4 videoQueries, 2 to 5 docTopics.
- buildPrompt: write it as the user speaking in first person ("Build a workflow
  that..."), naming the trigger, the services/nodes, and the key logic, in 2 to 5
  sentences. It should be self-contained and ready to paste, based on the best
  approach above.
- Keep everything practical and specific to n8n.`;

export async function POST(req: Request) {
  const { prompt } = await req.json();

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return NextResponse.json({ error: "Describe your workflow idea." }, { status: 400 });
  }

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

  try {
    const text = await geminiJson({ system: SYSTEM, user: prompt, maxTokens: 8000 });

    let data;
    try {
      data = JSON.parse(extractJson(text));
    } catch {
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
