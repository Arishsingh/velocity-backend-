// Robust JSON extraction for LLM output.
//
// The live model is a Gemma variant, which does NOT support Gemini's
// responseMimeType=application/json (see gemini.ts), so it returns free-form
// text: sometimes wrapped in ```json fences, sometimes with a stray sentence
// around the object, and frequently with trailing commas, literal newlines
// inside string values, or a body truncated at the token limit. A strict
// JSON.parse over a naive "first { … last }" slice fails on all of those and
// surfaces "the model returned an unexpected format" to the user.
//
// parseModelJson extracts the first balanced JSON value and repairs the common
// breakages, returning null only when nothing usable can be recovered.

export function parseModelJson<T = unknown>(raw: string): T | null {
  if (typeof raw !== "string" || !raw.trim()) return null;

  const stripped = stripFences(raw);
  const extracted = extractBalanced(stripped);

  // Try the cleanest candidate first, then progressively rawer fallbacks; for
  // each, retry once with trailing commas removed.
  for (const candidate of [extracted, stripped, raw]) {
    if (!candidate) continue;
    const direct = tryParse<T>(candidate);
    if (direct !== undefined) return direct;
    const repaired = tryParse<T>(removeTrailingCommas(candidate));
    if (repaired !== undefined) return repaired;
  }
  return null;
}

function tryParse<T>(s: string): T | undefined {
  try {
    return JSON.parse(s) as T;
  } catch {
    return undefined;
  }
}

function stripFences(s: string): string {
  return s.replace(/```(?:json)?/gi, "").trim();
}

function removeTrailingCommas(s: string): string {
  return s.replace(/,(\s*[}\]])/g, "$1");
}

// Extract the first balanced { } or [ ] value. While scanning, escape raw
// control characters that are illegal inside JSON strings, and if the input was
// truncated mid-value, close the open string and any open brackets so the
// result still parses.
function extractBalanced(s: string): string | null {
  const objAt = s.indexOf("{");
  const arrAt = s.indexOf("[");
  let start: number;
  if (objAt === -1) start = arrAt;
  else if (arrAt === -1) start = objAt;
  else start = Math.min(objAt, arrAt);
  if (start === -1) return null;

  const stack: string[] = [];
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = start; i < s.length; i++) {
    const ch = s[i];

    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      // Escape control characters that a strict parser rejects inside strings.
      if (ch === "\n") { out += "\\n"; continue; }
      if (ch === "\r") { out += "\\r"; continue; }
      if (ch === "\t") { out += "\\t"; continue; }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]");
      out += ch;
      continue;
    }
    if (ch === "}" || ch === "]") {
      out += ch;
      stack.pop();
      if (stack.length === 0) return out; // fully balanced — done
      continue;
    }
    out += ch;
  }

  // Reached the end with brackets still open → truncated. Best-effort close.
  if (inString) out += '"';
  out = removeTrailingCommas(out.replace(/,\s*$/, ""));
  while (stack.length) out += stack.pop();
  return out;
}
