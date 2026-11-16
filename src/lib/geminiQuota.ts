// Per-user quota for FREE (built-in Gemini) workflow generations.
//
// Users get GEMINI_WORKFLOW_LIMIT workflow generations on the house; after
// that the AI routes require their own Anthropic API key (see aiKey.ts /
// anthropic.ts). The count lives on the user's MongoDB document. If the
// database isn't configured we fail open (no cap) rather than breaking
// generation.

import { col, hasMongo, type UserDoc } from "@/lib/mongo";

export const GEMINI_WORKFLOW_LIMIT = 2;

export const GEMINI_LIMIT_MESSAGE =
  `You've used your ${GEMINI_WORKFLOW_LIMIT} free workflow generations. ` +
  "Add your own Anthropic API key (login page → \"Your Anthropic API key\") to keep building with Claude.";

export async function geminiWorkflowsUsed(userId: string): Promise<number> {
  if (!hasMongo()) return 0; // fail open when unconfigured
  try {
    const user = await (await col<UserDoc>("users")).findOne({ _id: userId });
    const raw = user?.geminiWorkflowsUsed;
    return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  } catch {
    return 0;
  }
}

export async function geminiQuotaExceeded(userId: string): Promise<boolean> {
  return (await geminiWorkflowsUsed(userId)) >= GEMINI_WORKFLOW_LIMIT;
}

// Best-effort atomic increment after a successful free generation.
export async function recordGeminiWorkflow(userId: string): Promise<void> {
  if (!hasMongo()) return;
  try {
    await (await col<UserDoc>("users")).updateOne(
      { _id: userId },
      { $inc: { geminiWorkflowsUsed: 1 } }
    );
  } catch {
    // never let quota bookkeeping break the response
  }
}
