import { NextResponse } from "next/server";

import { hasGemini } from "@/lib/gemini";
import {
  generateWorkflowFromPrompt,
  WorkflowGenerationError,
} from "@/lib/generateWorkflow";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

export const maxDuration = 60;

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
    const data = await generateWorkflowFromPrompt(prompt);
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof WorkflowGenerationError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status },
      );
    }
    const msg = err instanceof Error ? err.message : "Generation failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
