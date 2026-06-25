import { NextResponse } from "next/server";

import { geminiJson, hasGemini } from "@/lib/gemini";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

// Best-effort repair of a truncated JSON object: close an unterminated string
// and any open brackets so a cut-off response can still be parsed.
function repairJson(s: string): string {
  let str = s;
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  for (const ch of str) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") stack.pop();
  }
  if (inStr) str += '"';
  str = str.replace(/,\s*$/, "");
  while (stack.length) str += stack.pop();
  return str;
}

function parseGuide(text: string): Record<string, unknown> | null {
  const cleaned = extractJson(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    try {
      return JSON.parse(repairJson(cleaned));
    } catch {
      return null;
    }
  }
}

export const maxDuration = 60;

const SYSTEM = `You are Velocity's n8n integration guide. The user names an n8n node/tool
(e.g. "Webhook", "Gmail", "HTTP Request"). Explain how to use and integrate it.

Respond with ONLY a JSON object (no markdown fences) of this exact shape:
{
  "use": "one or two sentences on when and why someone would use this in a workflow",
  "whatItDoes": "one or two sentences on what the node actually does",
  "steps": ["clear, ordered steps to add and configure this node in n8n, naming the real fields/credentials to set"],
  "videoQuery": "a search phrase that would find a good tutorial video for this node",
  "docTopic": "what to look up in the n8n docs for this node"
}

Rules:
- Be concrete and specific to n8n: name the actual credential type, key parameters,
  and where things live in the node panel.
- 4 to 7 steps.
- NEVER invent or output URLs. Only provide the videoQuery and docTopic phrases —
  the app turns them into links.`;

export async function POST(req: Request) {
  const { tool } = await req.json();

  if (!tool || typeof tool !== "string" || !tool.trim()) {
    return NextResponse.json({ error: "A tool name is required." }, { status: 400 });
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
    const text = await geminiJson({
      system: SYSTEM,
      user: `n8n node/tool: ${tool}`,
      maxTokens: 8000,
    });

    const data = parseGuide(text);
    if (!data) {
      return NextResponse.json(
        { error: "The model returned an unexpected format. Try again." },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not load the guide.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
