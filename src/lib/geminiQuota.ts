// Per-user quota for FREE (built-in Gemini) workflow generations.
//
// Users get GEMINI_WORKFLOW_LIMIT workflow generations on the house; after
// that the AI routes require their own Anthropic API key (see aiKey.ts /
// anthropic.ts). The count lives in Supabase auth user_metadata via the admin
// client — persistent, and no extra table needed. If the admin client isn't
// configured we fail open (no cap) rather than breaking generation.

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export const GEMINI_WORKFLOW_LIMIT = 2;

export const GEMINI_LIMIT_MESSAGE =
  `You've used your ${GEMINI_WORKFLOW_LIMIT} free workflow generations. ` +
  "Add your own Anthropic API key (login page → \"Your Anthropic API key\") to keep building with Claude.";

const META_KEY = "gemini_workflows_used";

export async function geminiWorkflowsUsed(userId: string): Promise<number> {
  const admin = getSupabaseAdmin();
  if (!admin) return 0; // fail open when unconfigured

  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return 0;

  const raw = data.user.user_metadata?.[META_KEY];
  return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
}

export async function geminiQuotaExceeded(userId: string): Promise<boolean> {
  return (await geminiWorkflowsUsed(userId)) >= GEMINI_WORKFLOW_LIMIT;
}

// Best-effort increment after a successful free generation. A lost update
// under concurrency only under-counts by one — acceptable for a soft cap.
// The existing metadata is spread back in so nothing else gets clobbered.
export async function recordGeminiWorkflow(userId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  try {
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data.user) return;
    const meta = data.user.user_metadata ?? {};
    const raw = meta[META_KEY];
    const used = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
    await admin.auth.admin.updateUserById(userId, {
      user_metadata: { ...meta, [META_KEY]: used + 1 },
    });
  } catch {
    // never let quota bookkeeping break the response
  }
}
