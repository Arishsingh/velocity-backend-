export type N8nConn = { baseUrl: string; apiKey: string };
export type N8nResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };
export type N8nExecution = {
  id: string;
  status: string;
  startedAt: string | null;
  stoppedAt: string | null;
  finished: boolean;
};

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error("Instance URL must start with http:// or https://");
  }
  return trimmed;
}

export function editorUrl(baseUrl: string, id: string): string {
  return `${normalizeBaseUrl(baseUrl)}/workflow/${id}`;
}

// n8n's create endpoint rejects extra top-level props — keep only the four it accepts.
export function sanitizeForCreate(wf: Record<string, unknown>) {
  const settings =
    wf.settings && typeof wf.settings === "object"
      ? (wf.settings as Record<string, unknown>)
      : { executionOrder: "v1" };
  return {
    name: typeof wf.name === "string" && wf.name ? wf.name : "Velocity workflow",
    nodes: Array.isArray(wf.nodes) ? wf.nodes : [],
    connections:
      wf.connections && typeof wf.connections === "object" ? wf.connections : {},
    settings,
  };
}

async function call<T>(
  conn: N8nConn,
  path: string,
  init: RequestInit,
  shape: (json: unknown) => T,
): Promise<N8nResult<T>> {
  let res: Response;
  try {
    res = await fetch(`${normalizeBaseUrl(conn.baseUrl)}/api/v1${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        "X-N8N-API-KEY": conn.apiKey,
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    return { ok: false, status: 502, message: "Could not reach the n8n instance." };
  }
  if (!res.ok) {
    let message = `n8n returned ${res.status}`;
    try {
      const body = await res.json();
      if (body?.message) message = String(body.message);
    } catch {
      // keep default
    }
    if (res.status === 401) message = "n8n rejected the API key (401).";
    return { ok: false, status: res.status, message };
  }
  const json = await res.json().catch(() => ({}));
  return { ok: true, data: shape(json) };
}

export function verify(conn: N8nConn): Promise<N8nResult<true>> {
  return call(conn, "/workflows?limit=1", { method: "GET" }, () => true as const);
}

export function createWorkflow(
  conn: N8nConn,
  wf: Record<string, unknown>,
): Promise<N8nResult<{ id: string; name: string }>> {
  return call(
    conn,
    "/workflows",
    { method: "POST", body: JSON.stringify(sanitizeForCreate(wf)) },
    (j) => {
      const o = j as { id?: string; name?: string };
      return { id: String(o.id), name: String(o.name ?? "") };
    },
  );
}

export function setActive(
  conn: N8nConn,
  id: string,
  active: boolean,
): Promise<N8nResult<true>> {
  return call(
    conn,
    `/workflows/${encodeURIComponent(id)}/${active ? "activate" : "deactivate"}`,
    { method: "POST" },
    () => true as const,
  );
}

export function getWorkflow(
  conn: N8nConn,
  id: string,
): Promise<N8nResult<{ id: string; name: string; active: boolean }>> {
  return call(conn, `/workflows/${encodeURIComponent(id)}`, { method: "GET" }, (j) => {
    const o = j as { id?: string; name?: string; active?: boolean };
    return { id: String(o.id), name: String(o.name ?? ""), active: Boolean(o.active) };
  });
}

export function listExecutions(
  conn: N8nConn,
  workflowId: string,
  limit = 20,
): Promise<N8nResult<N8nExecution[]>> {
  return call(
    conn,
    `/executions?workflowId=${encodeURIComponent(workflowId)}&limit=${limit}`,
    { method: "GET" },
    (j) => {
      const data = (j as { data?: unknown[] }).data ?? [];
      return data.map((e) => {
        const o = e as Record<string, unknown>;
        return {
          id: String(o.id),
          status: String(o.status ?? (o.finished ? "success" : "unknown")),
          startedAt: (o.startedAt as string) ?? null,
          stoppedAt: (o.stoppedAt as string) ?? null,
          finished: Boolean(o.finished),
        };
      });
    },
  );
}
