// Server-only Claude helper for BYOK (bring-your-own-key) generation.
//
// When a request carries the user's own Anthropic API key (x-anthropic-key
// header, stored client-side only — see src/lib/aiKey.ts), the AI routes call
// Claude through this wrapper instead of the built-in Gemini. The key is used
// for the single request and never persisted.

import Anthropic from "@anthropic-ai/sdk";

import type { ChatMessage } from "@/lib/gemini";

const CLAUDE_MODEL = "claude-opus-4-8";

// Reads the user's key off the incoming request. Empty/absent → null.
export function anthropicKeyFrom(req: Request): string | null {
  const key = req.headers.get("x-anthropic-key")?.trim();
  return key || null;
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
