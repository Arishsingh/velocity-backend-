import { geminiJson } from "@/lib/gemini";
import { GENERATE_SYSTEM } from "@/lib/n8nPrompt";

type JsonRecord = Record<string, unknown>;

export type GeneratedWorkflow = {
  name?: string;
  summary?: string;
  services?: { name?: string; reason?: string }[];
  steps?: { title?: string; detail?: string }[];
  workflow: JsonRecord & {
    name?: string;
    nodes: unknown[];
    connections: JsonRecord;
  };
};

export class WorkflowGenerationError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message);
    this.name = "WorkflowGenerationError";
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function extractJson(text: string): string {
  const fenced = text.replace(/```(?:json)?/gi, "").trim();
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  return start !== -1 && end !== -1 ? fenced.slice(start, end + 1) : fenced;
}

function hasWorkflowShape(value: unknown): value is GeneratedWorkflow {
  if (!isRecord(value)) return false;
  const workflow = value.workflow;
  if (!isRecord(workflow)) return false;
  return Array.isArray(workflow.nodes) && isRecord(workflow.connections);
}

export async function generateWorkflowFromPrompt(
  prompt: string,
): Promise<GeneratedWorkflow> {
  const text = await geminiJson({
    system: GENERATE_SYSTEM,
    user: prompt,
    maxTokens: 16000,
  });

  let data: unknown;
  try {
    data = JSON.parse(extractJson(text));
  } catch {
    throw new WorkflowGenerationError(
      "The model returned an unexpected format. Try rephrasing.",
      502,
    );
  }

  if (!hasWorkflowShape(data)) {
    throw new WorkflowGenerationError(
      "The generated workflow was incomplete. Try again with a more specific prompt.",
      502,
    );
  }

  return data;
}
