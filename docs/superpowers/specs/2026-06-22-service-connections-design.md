# Service Connections — Design Spec

**Date:** 2026-06-22
**Status:** Approved for implementation
**Scope:** Turn the Connections page's mock service cards into real, per-user connections whose credentials are encrypted and stored in Velocity. Covers API-key/connection-string services (Notion, Stripe, Postgres) and OAuth services (Gmail, Google Sheets, Slack, GitHub) via a "bring your own OAuth app" flow.

## Decisions (from brainstorming)

- Credentials are **stored encrypted in Velocity** (AES-256-GCM, reusing `src/lib/crypto.ts`). They are captured/persisted, not yet pushed into n8n or used to call provider APIs.
- **One credential per (user, service)** — reconnecting overwrites.
- **OAuth = bring your own app.** The first time a user connects an OAuth service, they configure it by pasting their own OAuth **Client ID + Client Secret** (from an app they registered), using a redirect URI Velocity shows them. Those app creds are stored encrypted per user. No provider env-var secrets are required.
- All OAuth services share a **single callback route**; the service is carried in the OAuth `state`, so the user registers exactly one redirect URI per provider app.

## Non-goals (YAGNI)

- No token refresh or use of the stored credentials to call provider APIs (storage only for now).
- No pushing credentials into n8n (separate future feature).
- No "HTTP / Webhook" credential (it needs none) — the card shows a "no setup needed" state.
- Multiple credentials per service (only one; reconnect overwrites).

## Providers

| Service id | Name | kind | OAuth provider | Scopes (OAuth) |
|---|---|---|---|---|
| `gmail` | Gmail | oauth | `google` | `https://www.googleapis.com/auth/gmail.modify` |
| `google_sheets` | Google Sheets | oauth | `google` | `https://www.googleapis.com/auth/spreadsheets` |
| `slack` | Slack | oauth | `slack` | `chat:write,channels:read` |
| `github` | GitHub | oauth | `github` | `repo` |
| `notion` | Notion | api_key | — | — |
| `stripe` | Stripe | api_key | — | — |
| `postgres` | Postgres | connection_string | — | — |
| `http` | HTTP / Webhook | none | — | — |

OAuth providers (one app config covers all its services — e.g. one Google app serves Gmail + Sheets):

| provider | authorize URL | token URL | extra authorize params |
|---|---|---|---|
| `google` | `https://accounts.google.com/o/oauth2/v2/auth` | `https://oauth2.googleapis.com/token` | `access_type=offline&prompt=consent` |
| `slack` | `https://slack.com/oauth/v2/authorize` | `https://slack.com/api/oauth.v2.access` | — |
| `github` | `https://github.com/login/oauth/authorize` | `https://github.com/login/oauth/access_token` | — |

## Section 1 — Data model (`supabase/migrations/0003_service_connections.sql`)

Both tables RLS-scoped to `user_id = auth.uid()`.

```
oauth_app_configs                          -- the user's own OAuth app creds (bring-your-own-app)
  id                      uuid pk default gen_random_uuid()
  user_id                 uuid not null references auth.users(id) on delete cascade
  provider                text not null               -- 'google' | 'slack' | 'github'
  client_id               text not null
  client_secret_ciphertext text not null
  client_secret_iv        text not null
  client_secret_tag       text not null
  created_at              timestamptz not null default now()
  updated_at              timestamptz not null default now()
  unique (user_id, provider)

service_connections                        -- a connected service + its encrypted secret/token bundle
  id                uuid pk default gen_random_uuid()
  user_id           uuid not null references auth.users(id) on delete cascade
  service           text not null               -- 'gmail' | 'slack' | 'notion' | ...
  kind              text not null               -- 'oauth' | 'api_key' | 'connection_string'
  secret_ciphertext text not null               -- API key / connection string / OAuth token JSON
  secret_iv         text not null
  secret_tag        text not null
  meta              jsonb not null default '{}'  -- non-secret: account email, scope, etc.
  status            text not null default 'connected'
  created_at        timestamptz not null default now()
  updated_at        timestamptz not null default now()
  unique (user_id, service)
```

- Indexes: `oauth_app_configs(user_id)`, `service_connections(user_id)`.
- RLS: `for all using (user_id = auth.uid()) with check (user_id = auth.uid())` on both.
- Secret columns are read only server-side; API responses never include them.

## Section 2 — Provider registry (`src/lib/providers.ts`)

- `SERVICES`: the table above as typed config — `{ id, name, kind, oauthProvider?, scopes? }`.
- `OAUTH_PROVIDERS`: `{ authorizeUrl, tokenUrl, extra? }` per provider.
- Helpers: `getService(id)`, `serviceKind(id)`, `oauthProviderFor(serviceId)`.
- Pure module (no I/O) so it's trivially testable.

## Section 3 — API routes (all `getAuth` + RLS; bearer-token auth)

**Service credentials (API-key / connection-string)**
- `GET /api/connections/services` → `{ services: { service, kind, status, meta }[], oauthConfigured: string[] }` (which OAuth providers have an app config). No secrets.
- `POST /api/connections/services` → `{ service, secret }`. Validates the service is `api_key`/`connection_string`, encrypts, upserts on `(user_id, service)`. (No live provider verification in v1.)
- `DELETE /api/connections/services/[service]` → disconnect (delete the row).

**OAuth app config (bring-your-own-app)**
- `GET /api/connections/oauth-config` → `{ configured: { provider, client_id }[] }` (client_id is not secret; secret never returned).
- `POST /api/connections/oauth-config` → `{ provider, clientId, clientSecret }`. Encrypts the secret, upserts on `(user_id, provider)`.

**OAuth flow**
- `GET /api/connections/oauth/start?service=<id>` — looks up the service's OAuth provider + the user's app config; if missing → `400 { error: "configure first" }`. Builds the authorize URL (client_id, the shared redirect URI, scopes, `state`). Sets an httpOnly `oauth_state` cookie holding `{ nonce, service, userId }`; `redirect()`s to the provider.
- `GET /api/connections/oauth/callback?code=&state=` — verifies `state` against the cookie (CSRF), looks up the app config, exchanges `code` → tokens at the provider's token URL (provider-specific body), encrypts the token JSON, upserts a `service_connections` row (kind `oauth`, meta with scope/email when available), clears the cookie, and `redirect()`s to `/dashboard/connections?connected=<service>`. On error, redirect with `?error=<reason>`.

**Redirect URI:** `${APP_ORIGIN}/api/connections/oauth/callback`, where `APP_ORIGIN` = `process.env.APP_URL` or the request origin. This exact URI is shown in the configure modal and must be registered in the provider app. One per provider.

## Section 4 — Frontend (`src/app/dashboard/connections/page.tsx`)

Replace the mock `connect()` with real behavior on the existing service cards:

- On mount, fetch `GET /api/connections/services` → mark connected cards + remember which OAuth providers are configured.
- **api_key / connection_string** card → "Connect" opens an inline modal with a single secret field (labelled per `kind`) → `POST /api/connections/services` → card shows Connected.
- **oauth** card → "Connect":
  - if its OAuth provider is **not configured** → open a **Configure** modal showing the redirect URI to register + Client ID / Client Secret fields → `POST /api/connections/oauth-config` → then continue.
  - once configured → `window.location.href = /api/connections/oauth/start?service=<id>` (full-page redirect into the provider).
- After the callback redirect, read `?connected` / `?error` query params to show a toast/inline message and refresh state.
- **none** (HTTP/Webhook) card → shows "No credential needed".
- Connected cards expose **Disconnect** (`DELETE`). OAuth cards expose **Reconfigure**.

(The n8n-instances section built earlier stays at the top, unchanged.)

## Section 5 — Environment

No required new secrets (OAuth app creds are user-supplied and stored encrypted). Optional: `APP_URL` to pin the OAuth redirect origin (otherwise derived from the request). Reuses `ENCRYPTION_KEY` from the n8n feature.

## Section 6 — Build phases

1. **Storage + API-key/string services** — migration, provider registry, `services` routes, card connect/disconnect for Notion/Stripe/Postgres. Fully buildable and verifiable.
2. **OAuth app config** — `oauth-config` routes + the Configure modal. Verifiable (store/list app config).
3. **OAuth flow** — `start` + `callback` routes, Connect buttons, query-param result handling. Built now; goes live once the user registers each OAuth app and pastes its Client ID/Secret (the Configure modal walks them through it).

## Error handling

- `POST /services`: reject if the service isn't api_key/connection_string, or secret empty.
- `oauth/start`: 400 with a "configure first" signal if no app config.
- `oauth/callback`: state mismatch → redirect `?error=state`; token exchange failure → redirect `?error=<provider message>`; never persist on failure.
- `ENCRYPTION_KEY` missing → clear 500 on any save.

## Testing

No test runner. Verify via `tsc --noEmit`, ESLint, Turbopack compile, the 401 checks on each route, and a pure-function check of the provider registry helpers. OAuth end-to-end is **not testable without a registered provider app** — documented as a manual step for the user.

## Known limitations

- Stored credentials are inert for now (no API calls / token refresh / push to n8n).
- OAuth flow is unverifiable by the implementer until the user registers an app; the code follows each provider's documented authorize/token contract.
- The redirect URI must exactly match what the user registers; if `APP_URL` is unset it's derived from the request origin (fine for a single known origin, surprising behind proxies — document it).
