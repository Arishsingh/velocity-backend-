import { NextResponse } from "next/server";

import { hasGemini } from "@/lib/gemini";
import { resolveAnthropicKey } from "@/lib/anthropic";
import {
  GEMINI_LIMIT_MESSAGE,
  geminiQuotaExceeded,
  recordGeminiWorkflow,
} from "@/lib/geminiQuota";
import { getAuth } from "@/lib/auth";
import {
  generateWorkflowFromPrompt,
  WorkflowGenerationError,
} from "@/lib/generateWorkflow";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { prompt } = await req.json();

  if (!prompt || typeof prompt !== "string") {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 });
  }

  // Provider selection: user's own Anthropic key (BYOK) → Claude, uncapped and
  // exempt from the app rate limit. Otherwise the built-in Gemini, limited to
  // a few free generations.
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
    const limit = await checkRateLimit(`ip:${clientIp(req)}`);
    if (!limit.ok) {
      return NextResponse.json({ error: limit.message }, { status: 429 });
    }
  }

  try {
    const data = await generateWorkflowFromPrompt(prompt, anthropicKey);
    if (!anthropicKey) await recordGeminiWorkflow(auth.userId);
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
