import { geminiJson } from "@/lib/gemini";
import { claudeJson } from "@/lib/anthropic";
import { GENERATE_SYSTEM } from "@/lib/n8nPrompt";
import { parseModelJson } from "@/lib/parseModelJson";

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

function hasWorkflowShape(value: unknown): value is GeneratedWorkflow {
  if (!isRecord(value)) return false;
  const workflow = value.workflow;
  if (!isRecord(workflow)) return false;
  return Array.isArray(workflow.nodes) && isRecord(workflow.connections);
}

export async function generateWorkflowFromPrompt(
  prompt: string,
  // User's own Anthropic key (BYOK) routes generation to Claude; without it
  // the built-in Gemini is used.
  anthropicKey?: string | null,
): Promise<GeneratedWorkflow> {
  const text = anthropicKey
    ? await claudeJson({
        system: GENERATE_SYSTEM,
        user: prompt,
        maxTokens: 16000,
        apiKey: anthropicKey,
      })
    : await geminiJson({
        system: GENERATE_SYSTEM,
        user: prompt,
        maxTokens: 16000,
      });

  const data = parseModelJson(text);
  if (data === null) {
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
