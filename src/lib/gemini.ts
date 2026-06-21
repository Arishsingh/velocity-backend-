export const GEMINI_MODEL = "gemini-3-flash-preview";

// Google AI Studio limits for Gemma 4 31B
const RPM_LIMIT = 5; // requests per minute
const RPD_LIMIT = 20; // requests per day

let minuteHits: number[] = [];
let dayCount = 0;
let dayStart = Date.now();

function checkRateLimit() {
  const now = Date.now();
  minuteHits = minuteHits.filter((t) => now - t < 60_000);
  if (now - dayStart > 86_400_000) {
    dayStart = now;
    dayCount = 0;
  }
  if (minuteHits.length >= RPM_LIMIT) {
    throw new Error(
      `Rate limit reached (${RPM_LIMIT} requests/min). Please wait a few seconds and try again.`,
    );
  }
  if (dayCount >= RPD_LIMIT) {
    throw new Error(
      `Daily limit reached (${RPD_LIMIT} requests/day). Try again tomorrow.`,
    );
  }
  minuteHits.push(now);
  dayCount += 1;
}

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

  checkRateLimit();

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
        `The model is rate limited right now (${RPM_LIMIT}/min · ${RPD_LIMIT}/day). Please wait and retry.`,
      );
    }
    throw new Error(`Gemini error ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  return parts.map((p: GeminiPart) => p.text ?? "").join("");
}

// Gemma on the Gemini API does not support a separate system role —
// fold the system prompt into the first user turn.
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
