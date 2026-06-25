import { NextResponse } from "next/server";

import { geminiJson, hasGemini } from "@/lib/gemini";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

// Best-effort repair of a truncated JSON object: close an unterminated string
// and any open brackets so a cut-off response can still be parsed.
function repairJson(s: string): string {
  let str = s;
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  for (const ch of str) {
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") stack.pop();
  }
  if (inStr) str += '"';
  str = str.replace(/,\s*$/, "");
  while (stack.length) str += stack.pop();
  return str;
}

function parseAnalysis(text: string): Record<string, unknown> | null {
  const cleaned = extractJson(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    try {
      return JSON.parse(repairJson(cleaned));
    } catch {
      return null;
    }
  }
}

export const maxDuration = 60;

const SYSTEM = `You are Velocity's workflow monitor and error doctor. The user gives you an
n8n workflow as JSON, and OPTIONALLY a failed execution log or error message.

Inspect the workflow for anything that would make it fail or misbehave at runtime:
- required parameters left empty or set to placeholders
- missing or unconfigured credentials
- broken, dangling, or missing connections; nodes referenced in connections that
  don't exist; trigger nodes with nothing after them
- invalid or broken n8n expressions ({{ ... }}), references to a $node / field that
  doesn't exist upstream
- wrong or deprecated node types, unconfigured triggers
If an error log is provided, focus on explaining THAT specific failure and pinpoint
the exact node that produced it.

For EACH problem, identify the offending node by its exact "name" from the workflow,
explain in plain English WHY the error happens, and give concrete steps to fix it.

Respond with ONLY a JSON object (no markdown fences) of this exact shape:
{
  "status": "error" | "warning" | "healthy",
  "summary": "one or two sentence overall assessment of the workflow's health",
  "issues": [
    {
      "node": "exact node name from the workflow, or null for a workflow-level issue",
      "nodeType": "the node's type string, or null",
      "severity": "error" | "warning",
      "cause": "plain-English: why this error is coming / what is wrong",
      "fix": "clear, short numbered steps to solve it",
      "patch": "a concrete config or JSON change that resolves it, or null"
    }
  ]
}

Rules: Never invent nodes that aren't in the workflow. Order issues most severe
first. If the workflow looks healthy, return status "healthy", a short encouraging
summary, and an empty "issues" array.`;

export async function POST(req: Request) {
  const { workflow, errorLog } = await req.json();

  if (!workflow || typeof workflow !== "string" || !workflow.trim()) {
    return NextResponse.json(
      { error: "Paste a workflow JSON to analyze." },
      { status: 400 }
    );
  }

  if (!hasGemini()) {
    return NextResponse.json(
      { error: "AI isn't configured yet. Add GEMINI_API_KEY to .env.local." },
      { status: 500 }
    );
  }

  const limit = await checkRateLimit(`ip:${clientIp(req)}`);
  if (!limit.ok) {
    return NextResponse.json({ error: limit.message }, { status: 429 });
  }

  const hasLog = typeof errorLog === "string" && errorLog.trim().length > 0;
  const user = hasLog
    ? `WORKFLOW JSON:\n${workflow}\n\nEXECUTION ERROR LOG:\n${errorLog}`
    : `WORKFLOW JSON:\n${workflow}`;

  try {
    const text = await geminiJson({ system: SYSTEM, user, maxTokens: 8000 });

    const data = parseAnalysis(text);
    if (!data) {
      // Don't dump the raw (likely truncated) model output into the UI.
      return NextResponse.json({
        status: "warning",
        summary:
          "Couldn't parse the analysis response. Please run the analysis again.",
        issues: [],
      });
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Analysis failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
