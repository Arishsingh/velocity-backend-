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

// Find a workflow-shaped JSON string inside a single text blob.
function pickWorkflowJson(s: string): string | null {
  const trimmed = s.trim();

  const direct = tryParse(trimmed);
  if (hasNodes(direct)) return trimmed;

  // The blob may have prose around the JSON — slice from the first { to the
  // last } and try that.
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a !== -1 && b > a) {
    const slice = s.slice(a, b + 1);
    if (hasNodes(tryParse(slice))) return slice;
  }
  return null;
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
      const json = pickWorkflowJson(c);
      if (json) return json;
    }
  }
  return null;
}
