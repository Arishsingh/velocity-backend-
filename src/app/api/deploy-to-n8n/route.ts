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
  type N8nWorkflowDraft,
} from "@/lib/n8nApi";
import { parseModelJson } from "@/lib/parseModelJson";
import { checkRateLimit } from "@/lib/rateLimit";

export const maxDuration = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Pull an n8n workflow draft out of arbitrary JSON: accept either the workflow
// object itself ({ name, nodes, connections }) or a wrapper ({ workflow: {…} }).
function toWorkflowDraft(value: unknown): N8nWorkflowDraft | null {
  const parsed = typeof value === "string" ? parseModelJson(value) : value;
  if (!isRecord(parsed)) return null;
  const wf = isRecord(parsed.workflow) ? parsed.workflow : parsed;
  if (!Array.isArray(wf.nodes) || !isRecord(wf.connections)) return null;
  return wf as N8nWorkflowDraft;
}

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { prompt?: unknown; workflow?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const hasWorkflow = body.workflow !== undefined && body.workflow !== null;

  if (!prompt && !hasWorkflow) {
    return NextResponse.json(
      { error: "A workflow prompt or workflow JSON is required." },
      { status: 400 },
    );
  }

  // Generating from a prompt needs Gemini; deploying existing JSON does not.
  if (!hasWorkflow && !hasGemini()) {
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
    let workflowDraft: N8nWorkflowDraft;
    let fallbackName: string;

    if (hasWorkflow) {
      const draft = toWorkflowDraft(body.workflow);
      if (!draft) {
        return NextResponse.json(
          { error: "That doesn't look like a valid n8n workflow (missing nodes/connections)." },
          { status: 400 },
        );
      }
      workflowDraft = draft;
      fallbackName =
        (typeof draft.name === "string" && draft.name.trim()) ||
        "Velocity workflow";
    } else {
      const generated = await generateWorkflowFromPrompt(prompt);
      workflowDraft = generated.workflow;
      fallbackName =
        (typeof generated.name === "string" && generated.name.trim()) ||
        (typeof generated.workflow.name === "string" &&
          generated.workflow.name.trim()) ||
        "Velocity workflow";
    }

    const created = await createWorkflowInN8n(workflowDraft, fallbackName);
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
