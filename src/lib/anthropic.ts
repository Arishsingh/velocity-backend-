// Server-only Claude helper for BYOK (bring-your-own-key) generation.
//
// When a request carries the user's own Anthropic API key (x-anthropic-key
// header, stored client-side only — see src/lib/aiKey.ts), the AI routes call
// Claude through this wrapper instead of the built-in Gemini. The key is used
// for the single request and never persisted.

import Anthropic from "@anthropic-ai/sdk";

import { geminiJson, type ChatMessage } from "@/lib/gemini";

const CLAUDE_MODEL = "claude-opus-4-8";

// Anthropic key shape: sk-ant- prefix plus a reasonable body. Rejecting other
// shapes server-side keeps garbage out of the Anthropic client and stops a
// malformed header from silently burning the user's free Gemini quota.
const KEY_SHAPE = /^sk-ant-[A-Za-z0-9_-]{10,250}$/;

export const INVALID_KEY_MESSAGE =
  "Your Anthropic API key looks invalid — it should start with sk-ant-. " +
  "Re-enter it on the login page.";

// Reads the user's key off the incoming request. Absent → { key: null }.
// Present but malformed → { key: null, error } so routes can 400 instead of
// silently falling back to the free tier. The key is used for this single
// request only — never logged, stored, or echoed back.
export function resolveAnthropicKey(req: Request): {
  key: string | null;
  error?: string;
} {
  const raw = req.headers.get("x-anthropic-key")?.trim();
  if (!raw) return { key: null };
  if (!KEY_SHAPE.test(raw)) return { key: null, error: INVALID_KEY_MESSAGE };
  return { key: raw };
}

// Legacy alias (chat/generate-workflow used this before validation existed).
export function anthropicKeyFrom(req: Request): string | null {
  return resolveAnthropicKey(req).key;
}

// One-shot system+user prompt through whichever provider applies: the user's
// own Claude key when present, the built-in Gemini otherwise.
export async function aiJson({
  system,
  user,
  maxTokens,
  anthropicKey,
}: {
  system: string;
  user: string;
  maxTokens: number;
  anthropicKey: string | null;
}): Promise<string> {
  if (anthropicKey) {
    return claudeJson({ system, user, maxTokens, apiKey: anthropicKey });
  }
  return geminiJson({ system, user, maxTokens });
}

function friendlyError(err: unknown): Error {
  if (err instanceof Anthropic.AuthenticationError) {
    return new Error(
      "Your Anthropic API key was rejected. Check the key and try again.",
    );
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new Error(
      "Your Anthropic account is rate limited right now. Wait a moment and retry.",
    );
  }
  if (err instanceof Anthropic.APIError) {
    return new Error(`Anthropic API error: ${err.message}`);
  }
  return err instanceof Error ? err : new Error("Claude request failed.");
}

// Same shape as geminiChat(): system + alternating turns in, reply text out.
export async function claudeChat(
  messages: ChatMessage[],
  maxTokens: number,
  apiKey: string,
): Promise<string> {
  const client = new Anthropic({ apiKey });

  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const turns = messages
    .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
      m.role !== "system",
    )
    .map((m) => ({ role: m.role, content: m.content }));

  try {
    const response = await client.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      thinking: { type: "adaptive" },
      system: system || undefined,
      messages: turns,
    });
    if (response.stop_reason === "refusal") {
      throw new Error("Claude declined this request. Try rephrasing.");
    }
    return response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");
  } catch (err) {
    throw friendlyError(err);
  }
}

// Same shape as geminiJson(): one-shot system+user prompt, raw text out (the
// caller parses/validates the JSON).
export async function claudeJson({
  system,
  user,
  maxTokens,
  apiKey,
}: {
  system: string;
  user: string;
  maxTokens: number;
  apiKey: string;
}): Promise<string> {
  return claudeChat(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    maxTokens,
    apiKey,
  );
}
