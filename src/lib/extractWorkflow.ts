// Pull an n8n workflow JSON out of a conversation's assistant messages.
// Robust to fenced code blocks, surrounding prose, and missing fences — it
// looks for the JSON object that actually contains a `nodes` array.

type Msg = { role: string; content: string };

function hasNodes(o: unknown): o is { nodes: unknown[] } {
  return (
    !!o &&
    typeof o === "object" &&
    Array.isArray((o as { nodes?: unknown }).nodes)
  );
}

function tryParse(str: string): unknown {
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function uniquePush(results: string[], seen: Set<string>, json: string) {
  if (seen.has(json)) return;
  seen.add(json);
  results.push(json);
}

function collectJsonObjectSlices(s: string): string[] {
  const slices: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
      continue;
    }
    if (ch === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        slices.push(s.slice(start, i + 1));
        start = -1;
      }
    }
  }

  return slices;
}

// Find every workflow-shaped JSON string inside a single text blob.
export function extractWorkflowJsonsFromContent(s: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  const trimmed = s.trim();

  const direct = tryParse(trimmed);
  if (hasNodes(direct)) uniquePush(results, seen, trimmed);

  for (const slice of collectJsonObjectSlices(s)) {
    if (hasNodes(tryParse(slice))) uniquePush(results, seen, slice);
  }

  return results;
}

// Find the first workflow-shaped JSON string inside a single text blob.
export function extractWorkflowJsonFromContent(s: string): string | null {
  return extractWorkflowJsonsFromContent(s)[0] ?? null;
}

export function extractWorkflowJson(messages: Msg[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;

    // Candidates: each fenced code block, then the whole message as a fallback.
    const candidates: string[] = [];
    const fence = /```(?:\w*)\n?([\s\S]*?)```/g;
    let mm: RegExpExecArray | null;
    while ((mm = fence.exec(m.content))) candidates.push(mm[1]);
    candidates.push(m.content);

    for (const c of candidates) {
      const json = extractWorkflowJsonFromContent(c);
      if (json) return json;
    }
  }
  return null;
}
