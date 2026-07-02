// Client-side storage for the user's own Anthropic API key (BYOK).
//
// The key lives ONLY in this browser's localStorage — it is never persisted
// server-side. Every AI request attaches it via the `x-anthropic-key` header;
// the API routes use it to call Claude instead of the built-in Gemini (which
// is limited to a small number of free workflow generations per account).

const KEY = "velocity_anthropic_key";

export function getAnthropicKey(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setAnthropicKey(value: string) {
  try {
    if (typeof window === "undefined") return;
    const trimmed = value.trim();
    if (trimmed) localStorage.setItem(KEY, trimmed);
    else localStorage.removeItem(KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearAnthropicKey() {
  setAnthropicKey("");
}

// Header fragment to spread into fetch headers for AI routes.
export function anthropicKeyHeader(): Record<string, string> {
  const key = getAnthropicKey();
  return key ? { "x-anthropic-key": key } : {};
}
