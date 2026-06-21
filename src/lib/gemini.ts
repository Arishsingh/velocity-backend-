export const GEMINI_MODEL = "gemini-3-flash-preview";

// Rate limiting lives in src/lib/rateLimit.ts (Redis-backed, applied per route
// with a user/IP scope) so it works across instances and restarts.

export function hasGemini(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type GeminiPart = { text: string };
type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };

const DIRECTIVE =
  "CRITICAL: Output ONLY the final answer in the exact format requested. Do NOT include any reasoning, planning, internal monologue, bullet-point thoughts, restatement of the task, or commentary about your role. Begin the answer immediately.";

async function generate(
  contents: GeminiContent[],
  maxTokens: number,
  temperature: number,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents,
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      }),
    },
  );

  if (!res.ok) {
    const detail = await res.text();
    if (res.status === 429) {
      throw new Error(
        "The model is rate limited right now. Please wait a moment and retry.",
      );
    }
    throw new Error(`Gemini error ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p: GeminiPart) => p.text ?? "").join("");
}

// Fold the system prompt into the first user turn (this wrapper sends the
// system role inline rather than as a separate field).
export async function geminiChat(
  messages: ChatMessage[],
  maxTokens = 2000,
): Promise<string> {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const convo = messages.filter((m) => m.role !== "system");

  const contents: GeminiContent[] = convo.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  if (contents.length > 0 && system) {
    contents[0] = {
      ...contents[0],
      parts: [{ text: `${system}\n\n${contents[0].parts[0].text}` }],
    };
  }
  const last = contents.length - 1;
  if (last >= 0) {
    contents[last] = {
      ...contents[last],
      parts: [{ text: `${contents[last].parts[0].text}\n\n${DIRECTIVE}` }],
    };
  }

  return generate(contents, maxTokens, 0.4);
}

export async function geminiJson({
  system,
  user,
  maxTokens = 4000,
}: {
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<string> {
  const contents: GeminiContent[] = [
    { role: "user", parts: [{ text: `${system}\n\n${user}\n\n${DIRECTIVE}` }] },
  ];
  return generate(contents, maxTokens, 0.2);
}
