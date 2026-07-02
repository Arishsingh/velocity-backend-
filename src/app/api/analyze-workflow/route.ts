import { NextResponse } from "next/server";

import { hasGemini } from "@/lib/gemini";
import { aiJson, resolveAnthropicKey } from "@/lib/anthropic";
import { extractWorkflowJsonFromContent } from "@/lib/extractWorkflow";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

type Status = "error" | "warning" | "healthy";
type Severity = "error" | "warning";

type Issue = {
  node: string | null;
  nodeType: string | null;
  severity: Severity;
  cause: string;
  fix: string;
  patch: string | null;
};

type Analysis = {
  status: Status;
  summary: string;
  issues: Issue[];
};

type JsonRecord = Record<string, unknown>;

type WorkflowNode = JsonRecord & {
  name?: unknown;
  type?: unknown;
  parameters?: unknown;
  credentials?: unknown;
  disabled?: unknown;
};

function extractJson(s: string): string {
  const trimmed = s.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenceMatch?.[1] ?? trimmed;

  const start = candidate.indexOf("{");
  if (start === -1) return candidate;

  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i]!;
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return candidate.slice(start, i + 1);
    }
  }

  return candidate.slice(start);
}

function collectJsonObjectSlices(s: string): string[] {
  const slices: string[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;

    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }

    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
      continue;
    }
    if (ch === "}" && depth > 0) {
      depth--;
      if (depth === 0 && start !== -1) {
        slices.push(s.slice(start, i + 1));
        start = -1;
      }
    }
  }

  return slices;
}

function findIssuesArraySlice(s: string): string | null {
  const issuesKey = s.search(/"issues"\s*:/i);
  if (issuesKey === -1) return null;

  const start = s.indexOf("[", issuesKey);
  if (start === -1) return null;

  let depth = 0;
  let inStr = false;
  let esc = false;

  for (let i = start; i < s.length; i++) {
    const ch = s[i]!;

    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }

    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "[") {
      depth++;
      continue;
    }
    if (ch === "]") {
      depth--;
      if (depth === 0) return s.slice(start + 1, i);
    }
  }

  return s.slice(start + 1);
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

function toStringOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function isRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function parseJsonStringField(text: string, key: string): string | null {
  const match = text.match(new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, "i"));
  if (!match) return null;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1];
  }
}

function normalizeSeverity(value: unknown): Severity {
  return String(value).toLowerCase() === "warning" ? "warning" : "error";
}

function fallbackFix(): string {
  return [
    "1. Open the node configuration in n8n.",
    "2. Recheck required fields, credentials, and upstream references.",
    "3. Save the node and run the workflow again.",
  ].join("\n");
}

function normalizeIssue(value: unknown): Issue | null {
  if (!value || typeof value !== "object") return null;
  const issue = value as Record<string, unknown>;
  const node = toStringOrNull(issue.node);
  const nodeType = toStringOrNull(issue.nodeType);
  const cause =
    toStringOrNull(issue.cause) ??
    toStringOrNull(issue.reason) ??
    toStringOrNull(issue.problem);
  const fix = toStringOrNull(issue.fix) ?? fallbackFix();
  const patch =
    toStringOrNull(issue.patch) ??
    (issue.patch && typeof issue.patch === "object"
      ? JSON.stringify(issue.patch, null, 2)
      : null);

  if (!node && !nodeType && !cause && !patch) return null;

  return {
    node,
    nodeType,
    severity: normalizeSeverity(issue.severity),
    cause: cause ?? "This part of the workflow needs attention.",
    fix,
    patch,
  };
}

function addIssue(issues: Issue[], next: Issue) {
  const key = [
    next.node ?? "",
    next.nodeType ?? "",
    next.severity,
    next.cause,
    next.fix,
    next.patch ?? "",
  ].join("|");
  const exists = issues.some((issue) => {
    const current = [
      issue.node ?? "",
      issue.nodeType ?? "",
      issue.severity,
      issue.cause,
      issue.fix,
      issue.patch ?? "",
    ].join("|");
    return current === key;
  });
  if (!exists) issues.push(next);
}

function nodeName(node: WorkflowNode, index: number): string {
  return toStringOrNull(node.name) ?? `Node ${index + 1}`;
}

function nodeType(node: WorkflowNode): string | null {
  return toStringOrNull(node.type);
}

function isTriggerNode(type: string | null): boolean {
  if (!type) return false;
  return (
    /trigger/i.test(type) ||
    type.includes("webhook") ||
    type.includes("manualTrigger") ||
    type.includes("schedule") ||
    type.includes("cron")
  );
}

function collectConnectionTargets(value: unknown, targets: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((item) => collectConnectionTargets(item, targets));
    return targets;
  }
  if (!isRecord(value)) return targets;

  const maybeTarget = toStringOrNull(value.node);
  if (maybeTarget) {
    targets.push(maybeTarget);
    return targets;
  }

  Object.values(value).forEach((item) => collectConnectionTargets(item, targets));
  return targets;
}

function walkStrings(
  value: unknown,
  visit: (text: string, path: string[]) => void,
  path: string[] = [],
) {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, visit, [...path, String(index)]));
    return;
  }
  if (!isRecord(value)) return;
  Object.entries(value).forEach(([key, item]) => {
    walkStrings(item, visit, [...path, key]);
  });
}

function parseWorkflowInput(workflowText: string): JsonRecord | null {
  const candidates = [
    extractWorkflowJsonFromContent(workflowText),
    extractJson(workflowText),
    workflowText.trim(),
  ].filter((candidate): candidate is string => !!candidate && candidate.trim().length > 0);

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (isRecord(parsed)) return parsed;
    } catch {
      try {
        const parsed = JSON.parse(repairJson(candidate));
        if (isRecord(parsed)) return parsed;
      } catch {
        // try the next candidate
      }
    }
  }

  return null;
}

function localFallbackAnalysis(workflowText: string): Analysis {
  const parsed = parseWorkflowInput(workflowText);
  if (!parsed) {
    return {
      status: "warning",
      summary:
        "The AI response was incomplete, and the workflow JSON could not be parsed locally either.",
      issues: [
        {
          node: null,
          nodeType: null,
          severity: "warning",
          cause:
            "The Monitoring page could not recover a valid n8n workflow object from the provided text.",
          fix: [
            "1. Paste the raw n8n workflow JSON export.",
            "2. Remove any extra prose before or after the JSON.",
            "3. Run the analysis again.",
          ].join("\n"),
          patch: null,
        },
      ],
    };
  }

  const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
  const nodes = rawNodes.filter((node): node is WorkflowNode => isRecord(node));
  const connections = isRecord(parsed.connections) ? parsed.connections : {};
  const issues: Issue[] = [];

  if (nodes.length === 0) {
    return {
      status: "error",
      summary:
        "The AI response was incomplete, but local checks found that this workflow has no nodes.",
      issues: [
        {
          node: null,
          nodeType: null,
          severity: "error",
          cause: "An n8n workflow without nodes cannot execute any automation.",
          fix: [
            "1. Re-export the workflow from n8n.",
            "2. Confirm the JSON includes a non-empty `nodes` array.",
            "3. Run the analysis again.",
          ].join("\n"),
          patch: null,
        },
      ],
    };
  }

  const nodeMap = new Map<string, WorkflowNode>();
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();

  nodes.forEach((node, index) => {
    const name = nodeName(node, index);
    nodeMap.set(name, node);
    incoming.set(name, 0);
    outgoing.set(name, 0);
  });

  Object.entries(connections).forEach(([sourceName, payload]) => {
    if (!nodeMap.has(sourceName)) {
      addIssue(issues, {
        node: sourceName,
        nodeType: null,
        severity: "error",
        cause:
          "The workflow has connection data for a node name that does not exist in the nodes list.",
        fix: [
          "1. Open the workflow in n8n.",
          "2. Remove the broken connection or recreate the missing node.",
          "3. Save the workflow and rerun the analysis.",
        ].join("\n"),
        patch: null,
      });
    }

    const targets = collectConnectionTargets(payload);
    outgoing.set(sourceName, (outgoing.get(sourceName) ?? 0) + targets.length);

    targets.forEach((targetName) => {
      if (!nodeMap.has(targetName)) {
        addIssue(issues, {
          node: sourceName,
          nodeType: nodeType(nodeMap.get(sourceName) ?? {}),
          severity: "error",
          cause: `This node connects to "${targetName}", but that node does not exist in the workflow.`,
          fix: [
            "1. Reconnect the output to a real target node.",
            "2. Remove stale connections left by deleted nodes.",
            "3. Save and test the workflow again.",
          ].join("\n"),
          patch: null,
        });
        return;
      }

      incoming.set(targetName, (incoming.get(targetName) ?? 0) + 1);
    });
  });

  nodes.forEach((node, index) => {
    const name = nodeName(node, index);
    const type = nodeType(node);
    const hasIncoming = (incoming.get(name) ?? 0) > 0;
    const hasOutgoing = (outgoing.get(name) ?? 0) > 0;

    if (isTriggerNode(type) && !hasOutgoing) {
      addIssue(issues, {
        node: name,
        nodeType: type,
        severity: "warning",
        cause:
          "This trigger has no downstream nodes, so the workflow starts and then stops immediately.",
        fix: [
          "1. Add the next action node after this trigger.",
          "2. Connect the trigger output to that node.",
          "3. Save and rerun the workflow.",
        ].join("\n"),
        patch: null,
      });
    }

    if (!isTriggerNode(type) && !hasIncoming && !hasOutgoing) {
      addIssue(issues, {
        node: name,
        nodeType: type,
        severity: "warning",
        cause:
          "This node is isolated. It has no incoming or outgoing connections, so it never runs.",
        fix: [
          "1. Connect the node into the main workflow path.",
          "2. Or delete it if it is no longer needed.",
          "3. Save and rerun the workflow.",
        ].join("\n"),
        patch: null,
      });
    }

    if (isRecord(node.credentials)) {
      Object.entries(node.credentials).forEach(([credentialType, credentialValue]) => {
        if (!isRecord(credentialValue)) {
          addIssue(issues, {
            node: name,
            nodeType: type,
            severity: "error",
            cause: `The ${credentialType} credential reference is malformed.`,
            fix: [
              "1. Open the node credentials section.",
              "2. Re-select a valid credential entry.",
              "3. Save and test the node again.",
            ].join("\n"),
            patch: null,
          });
          return;
        }

        const credentialId = toStringOrNull(credentialValue.id);
        const credentialName = toStringOrNull(credentialValue.name);
        if (!credentialId && !credentialName) {
          addIssue(issues, {
            node: name,
            nodeType: type,
            severity: "error",
            cause: `The ${credentialType} credential is referenced but not actually selected.`,
            fix: [
              "1. Open the node credentials section.",
              "2. Choose or create the required credential.",
              "3. Save and run the workflow again.",
            ].join("\n"),
            patch: null,
          });
        }
      });
    }

    const params = isRecord(node.parameters) ? node.parameters : {};
    if (type?.includes("httpRequest")) {
      const url = toStringOrNull(params.url);
      if (!url) {
        addIssue(issues, {
          node: name,
          nodeType: type,
          severity: "error",
          cause: "The HTTP Request node has no URL configured.",
          fix: [
            "1. Open the node parameters.",
            "2. Enter the target request URL.",
            "3. Save and rerun the workflow.",
          ].join("\n"),
          patch: null,
        });
      } else if (/(your-|example\.com|replace|todo|changeme|placeholder)/i.test(url)) {
        addIssue(issues, {
          node: name,
          nodeType: type,
          severity: "warning",
          cause: "The HTTP Request URL still looks like a placeholder value.",
          fix: [
            "1. Replace the placeholder URL with the real endpoint.",
            "2. Verify any path parameters and query params.",
            "3. Save and test the node again.",
          ].join("\n"),
          patch: null,
        });
      }
    }

    walkStrings(params, (text) => {
      if (text.includes("{{") && !text.includes("}}")) {
        addIssue(issues, {
          node: name,
          nodeType: type,
          severity: "error",
          cause: "This node contains an n8n expression that is missing a closing `}}`.",
          fix: [
            "1. Open the field containing the expression.",
            "2. Close the expression braces correctly.",
            "3. Save and retest the workflow.",
          ].join("\n"),
          patch: null,
        });
      }

      const refs = Array.from(text.matchAll(/\$node\[['"]([^'"]+)['"]\]/g));
      refs.forEach((match) => {
        const referencedNode = match[1]?.trim();
        if (referencedNode && !nodeMap.has(referencedNode)) {
          addIssue(issues, {
            node: name,
            nodeType: type,
            severity: "error",
            cause: `This expression references "${referencedNode}", but that node is not present in the workflow.`,
            fix: [
              "1. Update the expression to point to an existing upstream node.",
              "2. Or restore the missing node if it was deleted.",
              "3. Save and rerun the workflow.",
            ].join("\n"),
            patch: null,
          });
        }
      });
    });
  });

  const structuralOnly = issues.length === 0;
  return {
    status: structuralOnly ? "warning" : inferStatus(null, issues),
    summary: structuralOnly
      ? "The AI response was incomplete. Local structural checks found no obvious wiring or configuration issues, but a deeper AI review still did not complete."
      : `The AI response was incomplete, but local structural checks recovered ${issues.length} issue${issues.length === 1 ? "" : "s"} in the workflow.`,
    issues,
  };
}

function inferStatus(rawStatus: unknown, issues: Issue[]): Status {
  const status = String(rawStatus).toLowerCase();
  if (status === "error" || status === "warning" || status === "healthy") {
    return status;
  }
  if (issues.some((issue) => issue.severity === "error")) return "error";
  if (issues.length > 0) return "warning";
  return "healthy";
}

function fallbackSummary(status: Status, issues: Issue[], partial = false): string {
  if (partial && issues.length > 0) {
    return "Recovered a partial analysis response. Review the issues below and rerun the analysis if you need a fuller report.";
  }
  if (status === "healthy") {
    return "The workflow looks healthy.";
  }
  if (status === "warning") {
    return issues.length > 0
      ? `Found ${issues.length} item${issues.length === 1 ? "" : "s"} that need attention.`
      : "The workflow needs attention.";
  }
  return issues.length > 0
    ? `Found ${issues.length} error${issues.length === 1 ? "" : "s"} in the workflow.`
    : "The workflow has errors that need fixing.";
}

function normalizeAnalysisShape(value: unknown, partial = false): Analysis | null {
  if (!value || typeof value !== "object") return null;

  const data = value as Record<string, unknown>;
  if (!("status" in data) && !("summary" in data) && !("issues" in data)) {
    return null;
  }
  const issues = Array.isArray(data.issues)
    ? data.issues.map(normalizeIssue).filter((issue): issue is Issue => issue !== null)
    : [];
  const status = inferStatus(data.status, issues);
  const summary = toStringOrNull(data.summary) ?? fallbackSummary(status, issues, partial);

  return { status, summary, issues };
}

function salvageAnalysis(text: string): Analysis | null {
  const issuesText = findIssuesArraySlice(text);
  const issues = issuesText
    ? collectJsonObjectSlices(issuesText)
        .map((slice) => {
          try {
            return JSON.parse(slice);
          } catch {
            try {
              return JSON.parse(repairJson(slice));
            } catch {
              return null;
            }
          }
        })
        .map(normalizeIssue)
        .filter((issue): issue is Issue => issue !== null)
    : [];

  const status = inferStatus(parseJsonStringField(text, "status"), issues);
  const summary =
    parseJsonStringField(text, "summary") ?? fallbackSummary(status, issues, true);

  if (!issuesText && issues.length === 0 && !parseJsonStringField(text, "summary")) {
    return null;
  }

  return { status, summary, issues };
}

function parseAnalysis(text: string): Analysis | null {
  const cleaned = extractJson(text);
  try {
    return normalizeAnalysisShape(JSON.parse(cleaned));
  } catch {
    try {
      return normalizeAnalysisShape(JSON.parse(repairJson(cleaned)), true);
    } catch {
      return salvageAnalysis(cleaned);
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
summary, and an empty "issues" array.

Keep the response compact:
- return at most 8 issues
- keep each "fix" to 3 short numbered steps max
- keep each "patch" brief or return null`;

export async function POST(req: Request) {
  const { workflow, errorLog } = await req.json();

  if (!workflow || typeof workflow !== "string" || !workflow.trim()) {
    return NextResponse.json(
      { error: "Paste a workflow JSON to analyze." },
      { status: 400 }
    );
  }

  // BYOK: user's own Anthropic key → Claude, no app rate limit.
  const { key: anthropicKey, error: keyError } = resolveAnthropicKey(req);
  if (keyError) {
    return NextResponse.json({ error: keyError }, { status: 400 });
  }

  if (!anthropicKey) {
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
  }

  const hasLog = typeof errorLog === "string" && errorLog.trim().length > 0;
  const user = hasLog
    ? `WORKFLOW JSON:\n${workflow}\n\nEXECUTION ERROR LOG:\n${errorLog}`
    : `WORKFLOW JSON:\n${workflow}`;

  try {
    const text = await aiJson({ system: SYSTEM, user, maxTokens: 12000, anthropicKey });

    const data = parseAnalysis(text);
    if (!data) {
      return NextResponse.json(localFallbackAnalysis(workflow));
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Analysis failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
