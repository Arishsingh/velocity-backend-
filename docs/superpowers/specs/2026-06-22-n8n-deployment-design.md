# n8n Deployment & Monitoring — Design Spec

**Date:** 2026-06-22
**Status:** Approved for implementation
**Scope:** Let users connect their own n8n instance(s), deploy Velocity-generated workflows to them via the n8n public REST API, and monitor those deployments (status + recent runs) from within Velocity.

## Goals

- Users connect one or more of **their own** n8n instances (self-hosted or n8n Cloud) with an instance URL + API key.
- A **"Deploy to n8n"** action pushes a generated workflow to a chosen instance, optionally activating it, and links back into the n8n editor.
- A **monitoring** view shows each deployment's status (active/inactive, last run, success/error counts) and a list of recent executions, pulled live from the n8n API.

## Non-goals (YAGNI)

- No OAuth — n8n deployment uses API keys the user creates in their n8n (Settings → n8n API).
- No Velocity-hosted/managed n8n.
- No automatic credential mapping — credential placeholders deploy unconfigured; the user finishes wiring credentials inside n8n.
- No webhook/push monitoring — Velocity polls the n8n API on page load / manual refresh.
- No editing/syncing a deployed workflow back from n8n (deploy is one-way create for v1).

## Decisions (from brainstorming)

- **Multiple instances** per user (e.g. staging + prod); the deploy flow shows a **per-deploy instance picker**.
- **API key encrypted at rest** (AES-256-GCM, app-level).
- **Monitoring depth = status + recent runs.**
- Instances are managed on the existing **Connections** page (currently a mock).

## n8n public REST API (the integration surface)

- `POST {base}/api/v1/workflows` — create. Header `X-N8N-API-KEY: <key>`. Body `{ name, nodes, connections, settings }`. **The endpoint rejects extra props** (`active`, `id`, `tags`, `pinData`) with "must NOT have additional properties" — payloads must be sanitized.
- `POST {base}/api/v1/workflows/{id}/activate` / `/deactivate`.
- `GET {base}/api/v1/workflows/{id}` and `GET {base}/api/v1/workflows?limit=1` (used to verify a connection).
- `GET {base}/api/v1/executions?workflowId={id}&limit={n}` — recent executions (fields: `id`, `status`, `startedAt`, `stoppedAt`, `finished`, `mode`).
- Editor deep link for a workflow: `{base}/workflow/{id}`.
- Availability: self-hosted (API key from Settings → n8n API) and n8n Cloud (paid tiers). Activation requires a trigger + valid credentials, so it can legitimately fail — surface the error.

## Section 1 — Data model (`supabase/migrations/0002_n8n_deployment.sql`)

Both tables RLS-scoped to `user_id = auth.uid()` (same pattern as `conversations`).

```
n8n_connections
  id                 uuid pk default gen_random_uuid()
  user_id            uuid not null references auth.users(id) on delete cascade
  name               text not null              -- user label, e.g. "Production"
  base_url           text not null              -- normalized, no trailing slash
  api_key_ciphertext text not null
  api_key_iv         text not null
  api_key_tag        text not null
  status             text not null default 'unverified'  -- 'verified' | 'unreachable' | 'unverified'
  created_at         timestamptz not null default now()
  updated_at         timestamptz not null default now()

deployments
  id              uuid pk default gen_random_uuid()
  user_id         uuid not null references auth.users(id) on delete cascade
  connection_id   uuid not null references n8n_connections(id) on delete cascade
  n8n_workflow_id text not null              -- id returned by the n8n create call
  name            text not null
  active          boolean not null default false
  deployed_at     timestamptz not null default now()
  updated_at      timestamptz not null default now()
```

- Indexes: `n8n_connections(user_id)`, `deployments(user_id, deployed_at desc)`, `deployments(connection_id)`.
- RLS: select/insert/update/delete where `user_id = auth.uid()` on both; `deployments` insert also checks the `connection_id` belongs to the user (subquery, mirroring the messages↔conversations policy).
- The encrypted key columns are never selectable by the client in practice — only the server (RLS-scoped client) reads them, and API responses omit them.

## Section 2 — Key encryption (`src/lib/crypto.ts`)

- **AES-256-GCM** via Node `crypto`. Key from `process.env.ENCRYPTION_KEY` (32 bytes, base64). Throws clearly if unset/wrong length.
- `encrypt(plaintext) -> { ciphertext, iv, tag }` (all base64); `decrypt({ ciphertext, iv, tag }) -> plaintext`.
- Used only in server routes; the plaintext key is held only transiently to call n8n.

## Section 3 — n8n API client (`src/lib/n8n.ts`)

A single module; all calls take a decrypted `{ baseUrl, apiKey }` and set `X-N8N-API-KEY`.

- `normalizeBaseUrl(url)` — strip trailing slash, require http(s).
- `verify(conn)` — `GET /api/v1/workflows?limit=1`; returns ok/unreachable/unauthorized.
- `sanitizeForCreate(wf)` — keep `{ name, nodes, connections, settings }`; drop `active`, `id`, `tags`, `pinData`; default `settings` to `{ executionOrder: 'v1' }` if missing.
- `createWorkflow(conn, wf)` — POST sanitized payload; returns the created `{ id, name }`.
- `activateWorkflow(conn, id)` / `deactivateWorkflow(conn, id)`.
- `getWorkflow(conn, id)` — for live active-state.
- `listExecutions(conn, workflowId, limit)` — recent executions.
- `editorUrl(conn, id)` — `${baseUrl}/workflow/${id}`.
- All methods normalize errors to `{ ok: false, status, message }` so routes can surface n8n's reason (bad key, unreachable, activation refused).

## Section 4 — API routes (all `getAuth` + RLS; bearer-token auth like existing routes)

- `GET /api/connections/n8n` — list the user's instances (id, name, base_url, status; **no key material**).
- `POST /api/connections/n8n` — `{ name, baseUrl, apiKey }`. Normalizes URL, calls `verify`, encrypts the key, inserts with resulting `status`. Returns the safe record. Rejects if verify fails (with the reason).
- `DELETE /api/connections/n8n/[id]` — remove an instance (cascades its deployments).
- `POST /api/deploy` — `{ connectionId, workflow, name, activate? }`. Loads + decrypts the connection (RLS-scoped), `createWorkflow`, optionally `activateWorkflow` (best-effort; report failure without failing the deploy record), insert a `deployments` row, return `{ deploymentId, n8nWorkflowId, editorUrl, activated }`.
- `GET /api/deployments` — list the user's deployments joined with connection name.
- `GET /api/deployments/[id]/status` — load the deployment + its connection, fetch live `getWorkflow` (active state) and `listExecutions`, return `{ active, lastRunAt, counts: { success, error, running }, recent: [...] }`. Counts derived from the fetched recent window (documented as recent-window, not all-time).

All routes that touch n8n surface its error message on failure (e.g. 401 bad key, 502 unreachable).

## Section 5 — Frontend

- **Connections page** (`src/app/dashboard/connections/page.tsx`): add a top **"n8n instances"** section — an "Add instance" form (name, base URL, API key) with a **Test & save** button (calls `POST /api/connections/n8n`), a list of connected instances with a status pill and delete, and inline help on creating an n8n API key. The existing mock service cards remain below under a separate heading (they represent credentials configured *inside* n8n — out of scope here).
- **Deploy action**: add **"Deploy to n8n"** to the workflow card (`CodeBlock` file card in `workflows/page.tsx`, alongside Open/Download). It opens a small picker: choose instance (from `GET /api/connections/n8n`), an "Activate after deploy" checkbox, Deploy button. On success show a confirmation with an **"Open in n8n"** link (editorUrl); on error show n8n's reason. If the user has no instances, the picker links to the Connections page.
- **Monitoring page** (`src/app/dashboard/monitoring/page.tsx`, currently a `<ComingSoon />` stub): list deployments (`GET /api/deployments`) with instance label, active/inactive, last-run time, success/error counts, and a recent-executions list per deployment (`GET /api/deployments/[id]/status`), with a manual refresh. Uses the existing dashboard/token-fetch conventions.

## Section 6 — Environment variables

Add (server-only): **`ENCRYPTION_KEY`** — 32-byte base64 used for AES-256-GCM. Document generation: `openssl rand -base64 32`. The app must error clearly on connection save if it's unset.

Existing env unchanged.

## Section 7 — Build order (phased in the implementation plan)

1. **Connect** — migration, `crypto.ts`, `n8n.ts` (verify/sanitize), connections routes, Connections-page UI. Independently testable (add/verify/delete an instance).
2. **Deploy** — deploy route + `createWorkflow`/`activate`, deploy picker on the workflow card. Testable (deploy a generated workflow, open it in n8n).
3. **Monitor** — deployments + status routes, monitoring page. Testable (see status + recent runs for a deployment).

## Error handling

- Connection save: verify before storing; on failure return n8n's reason and do not persist.
- Deploy: if `createWorkflow` fails, return the n8n error and persist nothing. If activation fails, the deployment still records (inactive) and the response notes activation was refused.
- Monitoring: per-deployment fetch failures degrade gracefully (show "unreachable" for that row), they don't break the page.
- `ENCRYPTION_KEY` missing → clear 500 on connection save (not a silent failure).

## Testing

No test runner is configured. Verify via `tsc --noEmit`, ESLint, and Turbopack compiles, plus manual checks against a real n8n instance (self-hosted local or Cloud) per phase. The pure units (`sanitizeForCreate`, `normalizeBaseUrl`, `crypto` round-trip) are good candidates if a test runner is added later.

## Known limitations

- Monitoring counts are over the recent-executions window the n8n API returns, not all-time aggregates.
- Activation can be refused by n8n (missing trigger/credentials) — surfaced, not auto-resolved.
- API keys grant full control of the user's instance; mitigated by AES-256-GCM at rest + server-only decryption, but `ENCRYPTION_KEY` must be managed as a real secret.
- Deploy is one-way (create). Re-deploying the same workflow creates a new n8n workflow; updating an existing one is future work.
