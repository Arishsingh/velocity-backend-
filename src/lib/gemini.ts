export const GEMINI_MODEL = "gemini-3-flash-preview";

// Tried in order when the primary model returns a quota-exhausted 429. Preview
// models have a tiny free-tier daily allowance (gemini-3-flash-preview = 20
// req/day), so once it's spent we transparently fall back to a stable model
// that still has quota — the app keeps working without billing. The quota 429
// returns instantly, so failover adds only one quick round-trip.
const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"];

// Signals the primary/fallback loop to try the next model.
class QuotaExhaustedError extends Error {}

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

const RATE_LIMIT_MESSAGE =
  "The model is rate limited right now. Please wait a moment and retry.";

const TEMPORARY_FAILURE_MESSAGE =
  "The AI provider hit a temporary internal error. Please try again in a moment.";

// A 429 whose body mentions quota/billing (or "limit: 0") means the API key's
// free-tier allowance is exhausted — retrying won't help, so say so plainly.
const QUOTA_MESSAGE =
  "Gemini API quota exhausted. Enable billing on your Google Cloud project, " +
  "or wait for the daily free-tier reset, then try again.";

function isQuotaExhausted(body: string): boolean {
  return /\blimit:\s*0\b|exceeded your current quota|billing/i.test(body);
}

// Transient provider failures are worth retrying. We retry a few times, but
// only wait when the API's suggested delay (Retry-After header or Gemini's
// RetryInfo body) is short — a long delay means the request likely won't
// recover inside the request budget, so we surface a user-facing message.
const MAX_RETRIES = 3;
const MAX_BACKOFF_MS = 12_000;

function isTransientStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

function suggestedDelayMs(res: Response, body: string): number | null {
  const header = res.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (!Number.isNaN(seconds)) return seconds * 1000;
  }
  const match = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  if (match) return Math.ceil(parseFloat(match[1]) * 1000);
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Try one model. Throws QuotaExhaustedError when that model's quota is spent so
// the caller can fail over to the next model.
async function generateWithModel(
  model: string,
  contents: GeminiContent[],
  maxTokens: number,
  temperature: number,
  jsonMode: boolean,
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");

  // Force valid JSON output when requested so the model spends its token
  // budget on the answer (not markdown fences) and returns parseable JSON.
  // Gemma models don't support responseMimeType, so skip it for them — the
  // prompts already ask for raw JSON and callers parse defensively.
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: maxTokens,
    temperature,
  };
  if (jsonMode && !model.startsWith("gemma")) {
    generationConfig.responseMimeType = "application/json";
  }

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents,
            generationConfig,
          }),
        },
      );
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        const backoff = 800 * 2 ** attempt;
        if (backoff <= MAX_BACKOFF_MS) {
          await sleep(backoff + Math.floor(Math.random() * 300));
          continue;
        }
      }
      throw new Error(
        err instanceof Error ? TEMPORARY_FAILURE_MESSAGE : "Request failed.",
      );
    }

    if (res.ok) {
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts ?? [];
      return parts.map((p: GeminiPart) => p.text ?? "").join("");
    }

    const detail = await res.text();
    // Quota exhaustion won't clear by retrying — fail over to the next model.
    if (res.status === 429 && isQuotaExhausted(detail)) {
      throw new QuotaExhaustedError(QUOTA_MESSAGE);
    }
    const transient = isTransientStatus(res.status);

    if (transient && attempt < MAX_RETRIES) {
      const suggested = suggestedDelayMs(res, detail);
      // Exponential fallback (0.8s, 1.6s, 3.2s) with jitter when no hint is given.
      const backoff = suggested ?? 800 * 2 ** attempt;
      if (backoff <= MAX_BACKOFF_MS) {
        await sleep(backoff + Math.floor(Math.random() * 300));
        continue;
      }
    }

    if (res.status === 429) {
      if (isQuotaExhausted(detail)) throw new QuotaExhaustedError(QUOTA_MESSAGE);
      throw new Error(RATE_LIMIT_MESSAGE);
    }
    if (res.status >= 500) {
      throw new Error(TEMPORARY_FAILURE_MESSAGE);
    }
    throw new Error(`Gemini error ${res.status}: ${detail}`);
  }
}

async function generate(
  contents: GeminiContent[],
  maxTokens: number,
  temperature: number,
  jsonMode = false,
): Promise<string> {
  const models = [GEMINI_MODEL, ...FALLBACK_MODELS];
  let lastQuota: QuotaExhaustedError | null = null;

  for (const model of models) {
    try {
      return await generateWithModel(model, contents, maxTokens, temperature, jsonMode);
    } catch (err) {
      // Only a spent quota triggers failover; every other error is terminal.
      if (err instanceof QuotaExhaustedError) {
        lastQuota = err;
        continue;
      }
      throw err;
    }
  }

  // All models exhausted their quota.
  throw lastQuota ?? new Error(QUOTA_MESSAGE);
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
  return generate(contents, maxTokens, 0.2, true);
}
