type JsonRecord = Record<string, unknown>;

export class N8nApiError extends Error {
  constructor(
    message: string,
    readonly status = 500,
  ) {
    super(message);
    this.name = "N8nApiError";
  }
}

export type N8nWorkflowDraft = JsonRecord & {
  name?: string;
  nodes: unknown[];
  connections: JsonRecord;
};

function isRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function rawApiBaseUrl(): string {
  return (
    process.env.N8N_API_BASE_URL?.trim() ??
    process.env.N8N_BASE_URL?.trim() ??
    ""
  );
}

export function getN8nApiBaseUrl(): string | null {
  const raw = rawApiBaseUrl();
  if (!raw) return null;

  const base = trimTrailingSlash(raw);
  if (/\/api\/v\d+$/i.test(base)) return base;
  return `${base}/api/v1`;
}

function getN8nEditorBaseUrl(): string | null {
  const editor = process.env.N8N_EDITOR_BASE_URL?.trim();
  if (editor) return trimTrailingSlash(editor);

  const api = getN8nApiBaseUrl();
  if (!api) return null;
  return api.replace(/\/api\/v\d+$/i, "");
}

export function getN8nWorkflowUrl(workflowId: string): string | null {
  const base = getN8nEditorBaseUrl();
  if (!base) return null;
  return `${base}/workflow/${encodeURIComponent(workflowId)}`;
}

export function hasN8nConfig(): boolean {
  return Boolean(getN8nApiBaseUrl() && process.env.N8N_API_KEY?.trim());
}

export function n8nConfigError(): string {
  return "n8n isn't configured yet. Add N8N_API_BASE_URL and N8N_API_KEY to the server environment.";
}

function extractErrorDetail(body: unknown, fallback: string): string {
  if (typeof body === "string" && body.trim()) return body.trim();
  if (isRecord(body)) {
    const candidates = [
      body.message,
      body.error,
      body.details,
      body.hint,
      body.reason,
    ];
    for (const candidate of candidates) {
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return fallback;
}

async function readJsonOrText(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function n8nFetch(path: string, init?: RequestInit): Promise<Response> {
  const base = getN8nApiBaseUrl();
  const apiKey = process.env.N8N_API_KEY?.trim();
  if (!base || !apiKey) {
    throw new N8nApiError(n8nConfigError(), 500);
  }

  const headers = new Headers(init?.headers);
  headers.set("X-N8N-API-KEY", apiKey);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  try {
    return await fetch(`${base}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    // A raw fetch throw here ("fetch failed") means we never reached n8n —
    // it's down, the URL is wrong, or nothing is listening on that port.
    // Surface an actionable message instead of the cryptic undici error.
    throw new N8nApiError(
      `Could not reach n8n at ${base.replace(/\/api\/v\d+$/i, "")}. Make sure n8n is running and N8N_API_BASE_URL is correct.`,
      502,
    );
  }
}

function sanitizeWorkflow(
  workflow: N8nWorkflowDraft,
  fallbackName: string,
): JsonRecord {
  if (!Array.isArray(workflow.nodes) || !isRecord(workflow.connections)) {
    throw new N8nApiError(
      "The generated workflow was incomplete. Try again with a more specific prompt.",
      502,
    );
  }

  const draft: JsonRecord = {
    name:
      typeof workflow.name === "string" && workflow.name.trim()
        ? workflow.name.trim()
        : fallbackName,
    nodes: workflow.nodes,
    connections: workflow.connections,
  };

  for (const key of [
    "settings",
    "pinData",
    "staticData",
    "meta",
    "tags",
    "versionId",
  ] as const) {
    const value = workflow[key];
    if (value !== undefined) draft[key] = value;
  }

  return draft;
}

function pickWorkflowId(body: unknown): string | null {
  if (!isRecord(body)) return null;
  const id = body.id;
  if (typeof id === "string" && id.trim()) return id.trim();
  if (typeof id === "number") return String(id);
  return null;
}

function pickWorkflowName(body: unknown, fallbackName: string): string {
  if (!isRecord(body)) return fallbackName;
  const name = body.name;
  return typeof name === "string" && name.trim() ? name.trim() : fallbackName;
}

export async function createWorkflowInN8n(
  workflow: N8nWorkflowDraft,
  fallbackName: string,
): Promise<{ workflowId: string; workflowName: string; workflowUrl: string | null }> {
  const payload = sanitizeWorkflow(workflow, fallbackName);
  const res = await n8nFetch("/workflows", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const body = await readJsonOrText(res);

  if (!res.ok) {
    throw new N8nApiError(
      `n8n rejected the workflow: ${extractErrorDetail(body, "Request failed.")}`,
      res.status,
    );
  }

  const workflowId = pickWorkflowId(body);
  if (!workflowId) {
    throw new N8nApiError(
      "n8n created the workflow, but did not return a workflow id.",
      502,
    );
  }

  return {
    workflowId,
    workflowName: pickWorkflowName(body, fallbackName),
    workflowUrl: getN8nWorkflowUrl(workflowId),
  };
}

export async function activateWorkflowInN8n(
  workflowId: string,
): Promise<{ activated: boolean; detail?: string }> {
  const methods: Array<"POST" | "PATCH"> = ["POST", "PATCH"];
  let lastDetail = "Activation failed.";

  for (const method of methods) {
    try {
      const res = await n8nFetch(
        `/workflows/${encodeURIComponent(workflowId)}/activate`,
        { method },
      );
      if (res.ok) return { activated: true };

      const body = await readJsonOrText(res);
      lastDetail = extractErrorDetail(body, `Activation failed (${res.status}).`);
      if (![404, 405].includes(res.status)) {
        return { activated: false, detail: lastDetail };
      }
    } catch (error) {
      lastDetail =
        error instanceof Error ? error.message : "Activation request failed.";
      return { activated: false, detail: lastDetail };
    }
  }

  return { activated: false, detail: lastDetail };
}
