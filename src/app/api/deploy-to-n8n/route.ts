import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import {
  generateWorkflowFromPrompt,
  WorkflowGenerationError,
} from "@/lib/generateWorkflow";
import { hasGemini } from "@/lib/gemini";
import {
  activateWorkflowInN8n,
  createWorkflowInN8n,
  hasN8nConfig,
  N8nApiError,
  n8nConfigError,
} from "@/lib/n8nApi";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { prompt?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return NextResponse.json(
      { error: "A workflow prompt is required." },
      { status: 400 },
    );
  }

  if (!hasGemini()) {
    return NextResponse.json(
      { error: "AI isn't configured yet. Add GEMINI_API_KEY to .env.local." },
      { status: 500 },
    );
  }

  if (!hasN8nConfig()) {
    return NextResponse.json({ error: n8nConfigError() }, { status: 500 });
  }

  const limit = await checkRateLimit(`user:${auth.userId}`);
  if (!limit.ok) {
    return NextResponse.json({ error: limit.message }, { status: 429 });
  }

  try {
    const generated = await generateWorkflowFromPrompt(prompt);
    const fallbackName =
      (typeof generated.name === "string" && generated.name.trim()) ||
      (typeof generated.workflow.name === "string" &&
        generated.workflow.name.trim()) ||
      "Velocity workflow";

    const created = await createWorkflowInN8n(generated.workflow, fallbackName);
    const activation = await activateWorkflowInN8n(created.workflowId);

    return NextResponse.json({
      workflowId: created.workflowId,
      workflowName: created.workflowName,
      workflowUrl: created.workflowUrl,
      activated: activation.activated,
      activationError: activation.activated ? undefined : activation.detail,
    });
  } catch (error) {
    if (
      error instanceof WorkflowGenerationError ||
      error instanceof N8nApiError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    const message =
      error instanceof Error ? error.message : "Could not send the workflow to n8n.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
