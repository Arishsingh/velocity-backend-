import { NextResponse } from "next/server";

import { geminiJson, hasGemini } from "@/lib/gemini";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";
import { GENERATE_SYSTEM } from "@/lib/n8nPrompt";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

export const maxDuration = 60;

const SYSTEM = GENERATE_SYSTEM;

export async function POST(req: Request) {
  const { prompt } = await req.json();

  if (!prompt || typeof prompt !== "string") {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 });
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
    const text = await geminiJson({ system: SYSTEM, user: prompt, maxTokens: 16000 });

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
    const msg = err instanceof Error ? err.message : "Generation failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
