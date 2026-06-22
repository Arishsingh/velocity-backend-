# n8n Deployment & Monitoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users connect their own n8n instance(s), deploy Velocity-generated workflows to them via the n8n REST API, and monitor those deployments (status + recent runs) from Velocity.

**Architecture:** Per-user encrypted n8n connections + a deployments mapping table in Supabase Postgres (RLS). A server-only n8n API client wraps the public REST API. Next.js route handlers (bearer-token auth, RLS-scoped Supabase client) expose connect/deploy/monitor; the dashboard Connections, workflow card, and Monitoring pages consume them.

**Tech Stack:** Next.js 16 (App Router, route handlers), React 19, TypeScript, Tailwind v4, Supabase (`@supabase/supabase-js`), Node `crypto` (AES-256-GCM), n8n public REST API.

## Global Constraints

- Next.js 16 route handlers: dynamic params are async — `{ params }: { params: Promise<{ id: string }> }`, `await params`.
- Auth on every new route via `getAuth(req)` from `src/lib/auth.ts` → returns `{ userId, db }` (RLS-scoped Supabase client) or `null` → respond `401`.
- Never return API key material to the client; encryption/decryption is server-only.
- No test runner exists — "verify" steps use `npx tsc --noEmit`, `npm run lint`, Turbopack dev compile, Node round-trip scripts, and manual checks. Run scripts from the project root so `node_modules` resolves.
- Follow existing conventions: `NextResponse.json`, semantic Tailwind tokens (`bg-card`, `text-foreground`…), `font-body`, lucide icons, the `authFetch` token helper pattern from `src/app/dashboard/workflows/page.tsx`.
- New env var (server-only): `ENCRYPTION_KEY` — 32-byte base64 (`openssl rand -base64 32`).
- n8n create API rejects extra props (`active`, `id`, `tags`, `pinData`); sanitize before POST. Header: `X-N8N-API-KEY`.

---

## Phase 1 — Connect

### Task 1: Database migration (connections + deployments + RLS)

**Files:**
- Create: `supabase/migrations/0002_n8n_deployment.sql`

**Interfaces:**
- Produces: tables `public.n8n_connections` and `public.deployments` with the columns referenced by all later tasks.

- [ ] **Step 1: Write the migration**

```sql
-- n8n deployment: per-user encrypted connections + deployment mapping.

create table if not exists public.n8n_connections (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  name               text not null,
  base_url           text not null,
  api_key_ciphertext text not null,
  api_key_iv         text not null,
  api_key_tag        text not null,
  status             text not null default 'unverified',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.deployments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  connection_id   uuid not null references public.n8n_connections (id) on delete cascade,
  n8n_workflow_id text not null,
  name            text not null,
  active          boolean not null default false,
  deployed_at     timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists n8n_connections_user_idx on public.n8n_connections (user_id);
create index if not exists deployments_user_deployed_idx on public.deployments (user_id, deployed_at desc);
create index if not exists deployments_connection_idx on public.deployments (connection_id);

alter table public.n8n_connections enable row level security;
alter table public.deployments enable row level security;

drop policy if exists n8n_connections_own on public.n8n_connections;
create policy n8n_connections_own on public.n8n_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists deployments_select_own on public.deployments;
create policy deployments_select_own on public.deployments
  for select using (user_id = auth.uid());

drop policy if exists deployments_modify_own on public.deployments;
create policy deployments_modify_own on public.deployments
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.n8n_connections c
      where c.id = deployments.connection_id and c.user_id = auth.uid()
    )
  );
```

- [ ] **Step 2: Apply it**

Run the file in the Supabase SQL editor (or `supabase db push`).

- [ ] **Step 3: Verify the tables exist**

Create `verify-tables.mjs` at the project root, run it, then delete it:

```js
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
const env = Object.fromEntries(
  fs.readFileSync(".env", "utf8").split("\n")
    .filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
for (const t of ["n8n_connections", "deployments"]) {
  const { error } = await db.from(t).select("*", { count: "exact", head: true });
  console.log(t + ":", error ? "MISSING " + error.code : "ok");
}
```

Run: `node verify-tables.mjs && rm verify-tables.mjs`
Expected: `n8n_connections: ok` and `deployments: ok`.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0002_n8n_deployment.sql
git commit -m "Add n8n connections + deployments tables with RLS"
```

---

### Task 2: AES-256-GCM crypto helper

**Files:**
- Create: `src/lib/crypto.ts`
- Modify: `.env` (add `ENCRYPTION_KEY`)

**Interfaces:**
- Produces: `encryptSecret(plain: string) => { ciphertext: string; iv: string; tag: string }` and `decryptSecret(parts: { ciphertext: string; iv: string; tag: string }) => string` (all values base64).

- [ ] **Step 1: Add the env var**

Append to `.env` (generate with `openssl rand -base64 32`):

```
# AES-256-GCM key for encrypting stored secrets (n8n API keys). 32 bytes, base64.
ENCRYPTION_KEY=<output of: openssl rand -base64 32>
```

- [ ] **Step 2: Write the module**

```ts
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

function key(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY is not set.");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be 32 bytes (base64). Generate: openssl rand -base64 32");
  }
  return buf;
}

export type Encrypted = { ciphertext: string; iv: string; tag: string };

export function encryptSecret(plain: string): Encrypted {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  };
}

export function decryptSecret({ ciphertext, iv, tag }: Encrypted): string {
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]);
  return plain.toString("utf8");
}
```

- [ ] **Step 3: Verify a round-trip**

Create `verify-crypto.mjs` at the project root:

```js
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
// Inline mirror of the module to test the algorithm with a throwaway key.
const k = randomBytes(32);
const iv = randomBytes(12);
const c = createCipheriv("aes-256-gcm", k, iv);
const ct = Buffer.concat([c.update("hello-secret", "utf8"), c.final()]);
const tag = c.getAuthTag();
const d = createDecipheriv("aes-256-gcm", k, iv);
d.setAuthTag(tag);
const out = Buffer.concat([d.update(ct), d.final()]).toString("utf8");
console.log(out === "hello-secret" ? "round-trip ok" : "FAILED");
```

Run: `node verify-crypto.mjs && rm verify-crypto.mjs`
Expected: `round-trip ok`

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/crypto.ts
git commit -m "Add AES-256-GCM secret encryption helper"
```

---

### Task 3: n8n API client

**Files:**
- Create: `src/lib/n8n.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks (operates on a plain `{ baseUrl, apiKey }`).
- Produces:
  - `normalizeBaseUrl(url: string) => string` (throws on non-http(s))
  - `sanitizeForCreate(wf: Record<string, unknown>) => { name; nodes; connections; settings }`
  - `editorUrl(baseUrl: string, id: string) => string`
  - `type N8nConn = { baseUrl: string; apiKey: string }`
  - `verify(conn: N8nConn) => Promise<N8nResult<true>>`
  - `createWorkflow(conn, wf) => Promise<N8nResult<{ id: string; name: string }>>`
  - `setActive(conn, id, active: boolean) => Promise<N8nResult<true>>`
  - `getWorkflow(conn, id) => Promise<N8nResult<{ id: string; name: string; active: boolean }>>`
  - `listExecutions(conn, workflowId, limit) => Promise<N8nResult<N8nExecution[]>>`
  - `type N8nResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string }`
  - `type N8nExecution = { id: string; status: string; startedAt: string | null; stoppedAt: string | null; finished: boolean }`

- [ ] **Step 1: Write the module**

```ts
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
```

- [ ] **Step 2: Verify the pure functions**

Create `verify-n8n.mjs` at the project root (mirrors the pure logic — no network):

```js
function normalizeBaseUrl(url) {
  const t = url.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(t)) throw new Error("bad");
  return t;
}
function sanitizeForCreate(wf) {
  return {
    name: wf.name || "Velocity workflow",
    nodes: Array.isArray(wf.nodes) ? wf.nodes : [],
    connections: wf.connections || {},
    settings: wf.settings || { executionOrder: "v1" },
  };
}
console.log(normalizeBaseUrl("https://x.app/") === "https://x.app" ? "url ok" : "url FAIL");
const s = sanitizeForCreate({ name: "W", nodes: [], connections: {}, active: true, id: "9", tags: ["a"] });
console.log(!("active" in s) && !("id" in s) && !("tags" in s) ? "sanitize ok" : "sanitize FAIL");
```

Run: `node verify-n8n.mjs && rm verify-n8n.mjs`
Expected: `url ok` and `sanitize ok`.

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/n8n.ts
git commit -m "Add n8n REST API client (verify, create, activate, executions)"
```

---

### Task 4: Connections API routes

**Files:**
- Create: `src/app/api/connections/n8n/route.ts`
- Create: `src/app/api/connections/n8n/[id]/route.ts`

**Interfaces:**
- Consumes: `getAuth` (`src/lib/auth.ts`); `encryptSecret` (`src/lib/crypto.ts`); `normalizeBaseUrl`, `verify` (`src/lib/n8n.ts`).
- Produces (HTTP):
  - `GET /api/connections/n8n` → `{ connections: { id, name, base_url, status }[] }`
  - `POST /api/connections/n8n` body `{ name, baseUrl, apiKey }` → `201 { connection: { id, name, base_url, status } }` or error
  - `DELETE /api/connections/n8n/[id]` → `{ ok: true }`

- [ ] **Step 1: Write the list/create route**

Create `src/app/api/connections/n8n/route.ts`:

```ts
import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { normalizeBaseUrl, verify } from "@/lib/n8n";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data, error } = await auth.db
    .from("n8n_connections")
    .select("id, name, base_url, status")
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[connections/n8n:GET]", error);
    return NextResponse.json({ error: "Could not load connections." }, { status: 500 });
  }
  return NextResponse.json({ connections: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: { name?: unknown; baseUrl?: unknown; apiKey?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  let baseUrl = "";
  try {
    baseUrl = normalizeBaseUrl(typeof body.baseUrl === "string" ? body.baseUrl : "");
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Invalid URL." },
      { status: 400 },
    );
  }
  if (!name || !apiKey) {
    return NextResponse.json({ error: "Name and API key are required." }, { status: 400 });
  }

  const check = await verify({ baseUrl, apiKey });
  if (!check.ok) {
    return NextResponse.json({ error: check.message }, { status: 400 });
  }

  let enc;
  try {
    enc = encryptSecret(apiKey);
  } catch {
    return NextResponse.json(
      { error: "Server key storage is not configured (ENCRYPTION_KEY)." },
      { status: 500 },
    );
  }

  const { data, error } = await auth.db
    .from("n8n_connections")
    .insert({
      user_id: auth.userId,
      name,
      base_url: baseUrl,
      api_key_ciphertext: enc.ciphertext,
      api_key_iv: enc.iv,
      api_key_tag: enc.tag,
      status: "verified",
    })
    .select("id, name, base_url, status")
    .single();

  if (error || !data) {
    console.error("[connections/n8n:POST]", error);
    return NextResponse.json({ error: "Could not save connection." }, { status: 500 });
  }
  return NextResponse.json({ connection: data }, { status: 201 });
}
```

- [ ] **Step 2: Write the delete route**

Create `src/app/api/connections/n8n/[id]/route.ts`:

```ts
import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const { error } = await auth.db.from("n8n_connections").delete().eq("id", id);
  if (error) {
    console.error("[connections/n8n/[id]:DELETE]", error);
    return NextResponse.json({ error: "Could not delete connection." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: no errors, lint exit 0.

Then start the dev server and confirm the route compiles:
Run: `rm -rf .next && npm run dev` (in another shell) then `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/connections/n8n -H 'content-type: application/json' -d '{}'`
Expected: `401` (no auth header → Unauthorized, proving the route is wired).

- [ ] **Step 4: Commit**

```bash
git add src/app/api/connections/n8n
git commit -m "Add n8n connection API routes (list/create/delete)"
```

---

### Task 5: Connections page — n8n instances section

**Files:**
- Modify: `src/app/dashboard/connections/page.tsx`

**Interfaces:**
- Consumes: `GET/POST/DELETE /api/connections/n8n`.
- Produces: nothing other tasks consume (UI).

- [ ] **Step 1: Add a token-fetch helper + n8n section to the page**

Replace the top of `src/app/dashboard/connections/page.tsx` (the `"use client"` import block and the start of the component) so it adds an n8n-instances section above the existing mock `SERVICES` grid. Add these imports and helper near the top (after the existing imports):

```tsx
import { useEffect, useState } from "react";
import { Check, Plug, Loader2, ExternalLink, Server, Trash2 } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

type N8nConn = { id: string; name: string; base_url: string; status: string };

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  return fetch(path, { ...init, headers });
}
```

- [ ] **Step 2: Add the n8n instances state + handlers inside the component**

Inside `ConnectionsPage`, above the existing `connect`/`count` logic, add:

```tsx
const [instances, setInstances] = useState<N8nConn[]>([]);
const [form, setForm] = useState({ name: "", baseUrl: "", apiKey: "" });
const [saving, setSaving] = useState(false);
const [connError, setConnError] = useState("");

useEffect(() => {
  (async () => {
    try {
      const res = await authFetch("/api/connections/n8n");
      const json = await res.json();
      if (res.ok) setInstances(json.connections ?? []);
    } catch {
      // leave empty
    }
  })();
}, []);

async function addInstance(e: React.FormEvent) {
  e.preventDefault();
  if (saving) return;
  setSaving(true);
  setConnError("");
  try {
    const res = await authFetch("/api/connections/n8n", {
      method: "POST",
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      setConnError(json.error ?? "Could not connect.");
    } else {
      setInstances((list) => [...list, json.connection]);
      setForm({ name: "", baseUrl: "", apiKey: "" });
    }
  } catch {
    setConnError("Network error. Try again.");
  } finally {
    setSaving(false);
  }
}

async function removeInstance(id: string) {
  try {
    await authFetch(`/api/connections/n8n/${id}`, { method: "DELETE" });
  } catch {
    // optimistic removal regardless
  }
  setInstances((list) => list.filter((c) => c.id !== id));
}
```

- [ ] **Step 3: Render the n8n section above the existing grid**

Immediately inside the page's outer `<div className="px-6 py-6 md:px-8">`, before the existing header block, insert:

```tsx
<section className="mb-10">
  <div className="flex items-center gap-2">
    <Server className="h-5 w-5 text-foreground" />
    <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
      n8n instances
    </h1>
  </div>
  <p className="mt-1 text-sm text-muted-foreground font-body">
    Connect your n8n (self-hosted or Cloud) to deploy and monitor workflows.
    Create an API key in n8n under Settings → n8n API.
  </p>

  <form
    onSubmit={addInstance}
    className="mt-4 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3"
  >
    <input
      placeholder="Label (e.g. Production)"
      value={form.name}
      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
      className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
    />
    <input
      placeholder="https://your-n8n.example.com"
      value={form.baseUrl}
      onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
      className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
    />
    <input
      type="password"
      placeholder="API key"
      value={form.apiKey}
      onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
      className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
    />
    <div className="sm:col-span-3 flex items-center gap-3">
      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
        {saving ? "Testing…" : "Test & save"}
      </button>
      {connError && <span className="text-sm text-red-500 font-body">{connError}</span>}
    </div>
  </form>

  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {instances.map((c) => (
      <div key={c.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground font-body">{c.name}</p>
          <p className="truncate text-xs text-muted-foreground font-body">{c.base_url}</p>
          <span className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 font-body">
            <Check className="h-3.5 w-3.5" />
            {c.status}
          </span>
        </div>
        <button
          onClick={() => removeInstance(c.id)}
          title="Remove"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-red-500"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    ))}
    {instances.length === 0 && (
      <p className="text-sm text-muted-foreground font-body">No instances connected yet.</p>
    )}
  </div>
</section>
```

Keep the existing mock services grid below; change its `<h1>` "Connections" to an `<h2 className="text-lg font-semibold ...">` titled "Service credentials" so there's one page-level `<h1>`.

- [ ] **Step 4: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: clean.
Then manually: `npm run dev`, open `/dashboard/connections`, add an instance pointing at a real n8n + API key, confirm it verifies and appears with status `verified`, and delete works.

- [ ] **Step 5: Commit**

```bash
git add src/app/dashboard/connections/page.tsx
git commit -m "Add n8n instances management to Connections page"
```

---

## Phase 2 — Deploy

### Task 6: Deploy API route

**Files:**
- Create: `src/app/api/deploy/route.ts`

**Interfaces:**
- Consumes: `getAuth`; `decryptSecret`; `createWorkflow`, `setActive`, `editorUrl` (`src/lib/n8n.ts`).
- Produces (HTTP): `POST /api/deploy` body `{ connectionId, workflow, name, activate? }` →
  `{ deploymentId, n8nWorkflowId, editorUrl, activated, activationError? }` or error.

- [ ] **Step 1: Write the route**

```ts
import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { createWorkflow, setActive, editorUrl } from "@/lib/n8n";

export const maxDuration = 60;

export async function POST(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let body: {
    connectionId?: unknown;
    workflow?: unknown;
    name?: unknown;
    activate?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const connectionId = typeof body.connectionId === "string" ? body.connectionId : "";
  const workflow =
    body.workflow && typeof body.workflow === "object"
      ? (body.workflow as Record<string, unknown>)
      : null;
  const activate = body.activate === true;
  if (!connectionId || !workflow) {
    return NextResponse.json(
      { error: "connectionId and workflow are required." },
      { status: 400 },
    );
  }

  const { data: conn, error: connErr } = await auth.db
    .from("n8n_connections")
    .select("id, base_url, api_key_ciphertext, api_key_iv, api_key_tag")
    .eq("id", connectionId)
    .maybeSingle();
  if (connErr) {
    console.error("[deploy: load connection]", connErr);
    return NextResponse.json({ error: "Could not load connection." }, { status: 500 });
  }
  if (!conn) {
    return NextResponse.json({ error: "Connection not found." }, { status: 404 });
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret({
      ciphertext: conn.api_key_ciphertext,
      iv: conn.api_key_iv,
      tag: conn.api_key_tag,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not decrypt the stored API key." },
      { status: 500 },
    );
  }

  const n8nConn = { baseUrl: conn.base_url, apiKey };
  const created = await createWorkflow(n8nConn, workflow);
  if (!created.ok) {
    return NextResponse.json({ error: created.message }, { status: 502 });
  }

  let activated = false;
  let activationError: string | undefined;
  if (activate) {
    const act = await setActive(n8nConn, created.data.id, true);
    activated = act.ok;
    if (!act.ok) activationError = act.message;
  }

  const name =
    typeof body.name === "string" && body.name.trim()
      ? body.name.trim()
      : created.data.name || "Velocity workflow";

  const { data: dep, error: depErr } = await auth.db
    .from("deployments")
    .insert({
      user_id: auth.userId,
      connection_id: connectionId,
      n8n_workflow_id: created.data.id,
      name,
      active: activated,
    })
    .select("id")
    .single();
  if (depErr || !dep) {
    console.error("[deploy: insert]", depErr);
    // The workflow exists in n8n; report partial success with the link.
    return NextResponse.json(
      {
        error: "Deployed to n8n but could not record it.",
        n8nWorkflowId: created.data.id,
        editorUrl: editorUrl(conn.base_url, created.data.id),
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    deploymentId: dep.id,
    n8nWorkflowId: created.data.id,
    editorUrl: editorUrl(conn.base_url, created.data.id),
    activated,
    activationError,
  });
}
```

- [ ] **Step 2: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: clean.
Then: `curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:3000/api/deploy -d '{}'`
Expected: `401`.

- [ ] **Step 3: Commit**

```bash
git add src/app/api/deploy/route.ts
git commit -m "Add deploy route (create + optional activate on n8n)"
```

---

### Task 7: Deploy picker on the workflow card

**Files:**
- Create: `src/components/DeployToN8n.tsx`
- Modify: `src/app/dashboard/workflows/page.tsx` (use it in the `CodeBlock` JSON card)

**Interfaces:**
- Consumes: `GET /api/connections/n8n`, `POST /api/deploy`.
- Produces: `<DeployToN8n workflowJson={string} />` component.

- [ ] **Step 1: Write the component**

Create `src/components/DeployToN8n.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Rocket, Loader2, ExternalLink } from "lucide-react";
import Link from "next/link";

import { getSupabase } from "@/lib/supabase";

type Conn = { id: string; name: string; base_url: string; status: string };

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  return fetch(path, { ...init, headers });
}

export default function DeployToN8n({ workflowJson }: { workflowJson: string }) {
  const [open, setOpen] = useState(false);
  const [conns, setConns] = useState<Conn[] | null>(null);
  const [connId, setConnId] = useState("");
  const [activate, setActivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ editorUrl: string; activated: boolean } | null>(null);

  async function openPicker() {
    setOpen(true);
    setError("");
    setDone(null);
    if (conns === null) {
      try {
        const res = await authFetch("/api/connections/n8n");
        const json = await res.json();
        const list: Conn[] = res.ok ? json.connections ?? [] : [];
        setConns(list);
        if (list[0]) setConnId(list[0].id);
      } catch {
        setConns([]);
      }
    }
  }

  async function deploy() {
    if (busy || !connId) return;
    let workflow: unknown;
    try {
      workflow = JSON.parse(workflowJson);
    } catch {
      setError("This workflow is not valid JSON.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await authFetch("/api/deploy", {
        method: "POST",
        body: JSON.stringify({ connectionId: connId, workflow, activate }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Deploy failed.");
      } else {
        setDone({ editorUrl: json.editorUrl, activated: json.activated });
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        onClick={openPicker}
        className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
      >
        <Rocket className="h-3.5 w-3.5" />
        Deploy
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-foreground font-body">Deploy to n8n</h3>

            {conns === null ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground font-body">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading instances…
              </p>
            ) : done ? (
              <div className="mt-4">
                <p className="text-sm text-foreground font-body">
                  Deployed{done.activated ? " and activated" : ""}.
                </p>
                <Link
                  href={done.editorUrl}
                  target="_blank"
                  className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent font-body"
                >
                  <ExternalLink className="h-4 w-4" /> Open in n8n
                </Link>
              </div>
            ) : conns.length === 0 ? (
              <div className="mt-4 text-sm text-muted-foreground font-body">
                No n8n instance connected.{" "}
                <Link href="/dashboard/connections" className="text-accent">
                  Connect one →
                </Link>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-3">
                <select
                  value={connId}
                  onChange={(e) => setConnId(e.target.value)}
                  className="h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
                >
                  {conns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.base_url}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-sm text-foreground font-body">
                  <input
                    type="checkbox"
                    checked={activate}
                    onChange={(e) => setActivate(e.target.checked)}
                  />
                  Activate after deploy
                </label>
                {error && <p className="text-sm text-red-500 font-body">{error}</p>}
                <button
                  onClick={deploy}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                  {busy ? "Deploying…" : "Deploy"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
```

- [ ] **Step 2: Use it in the workflow card**

In `src/app/dashboard/workflows/page.tsx`, add the import near the other imports:

```tsx
import DeployToN8n from "@/components/DeployToN8n";
```

In `CodeBlock`, inside the JSON file card's right-side action group (the `<span className="flex shrink-0 items-center gap-1.5">` that holds Copy/Download/Open), add `<DeployToN8n workflowJson={code} />` as the first child so the actions read Deploy · Copy · Download · Open.

- [ ] **Step 3: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: clean.
Then manually: generate a workflow in the chat, click **Deploy**, pick an instance, deploy, and confirm "Open in n8n" loads the created workflow.

- [ ] **Step 4: Commit**

```bash
git add src/components/DeployToN8n.tsx src/app/dashboard/workflows/page.tsx
git commit -m "Add Deploy to n8n picker on workflow cards"
```

---

## Phase 3 — Monitor

### Task 8: Deployments + status routes

**Files:**
- Create: `src/app/api/deployments/route.ts`
- Create: `src/app/api/deployments/[id]/status/route.ts`

**Interfaces:**
- Consumes: `getAuth`; `decryptSecret`; `getWorkflow`, `listExecutions` (`src/lib/n8n.ts`).
- Produces (HTTP):
  - `GET /api/deployments` → `{ deployments: { id, name, n8n_workflow_id, active, deployed_at, connection: { id, name, base_url } }[] }`
  - `GET /api/deployments/[id]/status` → `{ active, lastRunAt, counts: { success, error, running }, recent: N8nExecution[] }` or `{ unreachable: true, message }`

- [ ] **Step 1: Write the list route**

Create `src/app/api/deployments/route.ts`:

```ts
import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data, error } = await auth.db
    .from("deployments")
    .select(
      "id, name, n8n_workflow_id, active, deployed_at, connection:n8n_connections(id, name, base_url)",
    )
    .order("deployed_at", { ascending: false });

  if (error) {
    console.error("[deployments:GET]", error);
    return NextResponse.json({ error: "Could not load deployments." }, { status: 500 });
  }
  return NextResponse.json({ deployments: data ?? [] });
}
```

- [ ] **Step 2: Write the status route**

Create `src/app/api/deployments/[id]/status/route.ts`:

```ts
import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { getWorkflow, listExecutions } from "@/lib/n8n";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await getAuth(req);
  if (!auth) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { id } = await params;
  const { data: dep, error } = await auth.db
    .from("deployments")
    .select(
      "id, n8n_workflow_id, connection:n8n_connections(base_url, api_key_ciphertext, api_key_iv, api_key_tag)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[deployments/status]", error);
    return NextResponse.json({ error: "Could not load deployment." }, { status: 500 });
  }
  if (!dep || !dep.connection) {
    return NextResponse.json({ error: "Deployment not found." }, { status: 404 });
  }

  const conn = dep.connection as unknown as {
    base_url: string;
    api_key_ciphertext: string;
    api_key_iv: string;
    api_key_tag: string;
  };

  let apiKey: string;
  try {
    apiKey = decryptSecret({
      ciphertext: conn.api_key_ciphertext,
      iv: conn.api_key_iv,
      tag: conn.api_key_tag,
    });
  } catch {
    return NextResponse.json({ unreachable: true, message: "Key decode failed." });
  }

  const n8nConn = { baseUrl: conn.base_url, apiKey };
  const wf = await getWorkflow(n8nConn, dep.n8n_workflow_id);
  const ex = await listExecutions(n8nConn, dep.n8n_workflow_id, 20);

  if (!wf.ok && !ex.ok) {
    return NextResponse.json({ unreachable: true, message: wf.message });
  }

  const recent = ex.ok ? ex.data : [];
  const counts = {
    success: recent.filter((e) => e.status === "success").length,
    error: recent.filter((e) => e.status === "error").length,
    running: recent.filter((e) => !e.finished).length,
  };
  const lastRunAt = recent[0]?.startedAt ?? null;

  return NextResponse.json({
    active: wf.ok ? wf.data.active : false,
    lastRunAt,
    counts,
    recent,
  });
}
```

- [ ] **Step 3: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: clean.
Then: `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/deployments`
Expected: `401`.

- [ ] **Step 4: Commit**

```bash
git add src/app/api/deployments
git commit -m "Add deployments list + live status routes"
```

---

### Task 9: Monitoring page

**Files:**
- Modify: `src/app/dashboard/monitoring/page.tsx`

**Interfaces:**
- Consumes: `GET /api/deployments`, `GET /api/deployments/[id]/status`.

- [ ] **Step 1: Replace the stub with the monitoring view**

Replace the contents of `src/app/dashboard/monitoring/page.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, ExternalLink, CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";

import { getSupabase } from "@/lib/supabase";

type Deployment = {
  id: string;
  name: string;
  n8n_workflow_id: string;
  active: boolean;
  deployed_at: string;
  connection: { id: string; name: string; base_url: string } | null;
};
type Status = {
  active: boolean;
  lastRunAt: string | null;
  counts: { success: number; error: number; running: number };
  recent: { id: string; status: string; startedAt: string | null }[];
} | { unreachable: true; message: string };

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { ...init, headers });
}

export default function MonitoringPage() {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await authFetch("/api/deployments");
      const json = await res.json();
      const list: Deployment[] = res.ok ? json.deployments ?? [] : [];
      setDeployments(list);
      await Promise.all(
        list.map(async (d) => {
          try {
            const r = await authFetch(`/api/deployments/${d.id}/status`);
            const s = await r.json();
            setStatuses((prev) => ({ ...prev, [d.id]: s }));
          } catch {
            setStatuses((prev) => ({
              ...prev,
              [d.id]: { unreachable: true, message: "Unreachable" },
            }));
          }
        }),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
            Monitoring
          </h1>
          <p className="mt-1 text-sm text-muted-foreground font-body">
            Status and recent runs for your deployed n8n workflows.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {loading && deployments.length === 0 ? (
        <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground font-body">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : deployments.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground font-body">
          No deployments yet. Deploy a workflow from the Workflows chat.
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-3">
          {deployments.map((d) => {
            const s = statuses[d.id];
            const unreachable = s && "unreachable" in s;
            return (
              <div key={d.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground font-body">
                      {d.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground font-body">
                      {d.connection?.name ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {s && !unreachable && (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-body">
                          <CircleCheck className="h-3.5 w-3.5" />
                          {(s as { counts: { success: number } }).counts.success}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-red-500 font-body">
                          <CircleX className="h-3.5 w-3.5" />
                          {(s as { counts: { error: number } }).counts.error}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-body ${
                            (s as { active: boolean }).active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {(s as { active: boolean }).active ? "Active" : "Inactive"}
                        </span>
                      </>
                    )}
                    {unreachable && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground font-body">
                        Unreachable
                      </span>
                    )}
                    {!s && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                    {d.connection && (
                      <Link
                        href={`${d.connection.base_url}/workflow/${d.n8n_workflow_id}`}
                        target="_blank"
                        className="text-muted-foreground hover:text-foreground"
                        title="Open in n8n"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Type-check, lint, compile**

Run: `npx tsc --noEmit && npm run lint`
Expected: clean.
Then manually: deploy a workflow, open `/dashboard/monitoring`, confirm the deployment lists with status + counts, and Refresh re-fetches.

- [ ] **Step 3: Commit**

```bash
git add src/app/dashboard/monitoring/page.tsx
git commit -m "Add n8n deployment monitoring page"
```

---

## Self-Review

- **Spec coverage:** §1 data model → Task 1; §2 encryption → Task 2; §3 n8n client → Task 3; §4 routes → Tasks 4 (connections), 6 (deploy), 8 (deployments/status); §5 frontend → Tasks 5 (connections), 7 (deploy picker), 9 (monitoring); §6 env → Task 2 Step 1; §7 build order → Phases 1–3. All covered.
- **Type consistency:** `N8nConn`, `N8nResult`, `N8nExecution`, `Encrypted`, and the route payload shapes are defined once (Tasks 2/3) and reused verbatim by Tasks 4/6/8. `editorUrl(baseUrl, id)` signature matches all call sites. Deployment/connection column names match the migration (Task 1).
- **Placeholders:** none — every step has full code or an exact command.

## Notes for the implementer

- The Supabase nested-select alias `connection:n8n_connections(...)` returns an object (or array depending on the client version) — the status route casts it via `as unknown as {...}`; if your `@supabase/supabase-js` types it as an array, index `[0]` before use.
- Activation legitimately fails when a workflow has no trigger or unconfigured credentials — that's surfaced as `activationError`, not a hard failure.
- Run the migration (Task 1) against **each** Supabase project in use (you have two).
