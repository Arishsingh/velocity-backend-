# Chat Memory for Workflow Chats — Design Spec

**Date:** 2026-06-21
**Status:** Approved for implementation
**Scope:** Persist the `/dashboard/workflows` chat per user as multiple reloadable conversations (ChatGPT-style), backed by Supabase Postgres, with Redis for rate limiting and a hot cache of recent messages.

## Goals

- Workflow chats survive page reloads and are stored per user.
- Users have many named conversations: a sidebar lists them, clicking reloads full history, "New chat" starts a fresh thread, conversations can be deleted.
- Recent history is replayed into the model so it remembers the current thread.
- A real, cross-instance rate limiter replaces the broken in-memory one.

## Non-goals (YAGNI)

- No vector database / `pgvector` / semantic search / RAG (`zvec` evaluated and rejected — it is an embedded in-process DB, mismatched with both serverless testing and a horizontally-scaled prod server).
- No persistence of the `ai-assistant` one-shot generate/explain endpoints.
- No caching of the `/api/templates` proxy (Next `revalidate` already covers it).
- No full `@supabase/ssr` cookie/middleware auth refactor (tracked separately in the review).

## Deployment context

- **Prod:** a long-running proper server (not Vercel). Vercel is used only for testing.
- Consequence: all state lives in Postgres + Redis, never in process memory, so the same code is correct on ephemeral Vercel functions and on a multi-instance prod server.
- **Redis is strictly a cache and rate-limit store — Postgres is always the source of truth.** Every message is written to Postgres first; if Redis is down, chat still works (slower) and the rate limiter fails open.

## Section 1 — Data model (Supabase Postgres)

Migration `supabase/migrations/0001_chat_memory.sql` (plain SQL; run via Supabase SQL editor now, Supabase CLI on prod later).

```
conversations
  id          uuid pk default gen_random_uuid()
  user_id     uuid not null references auth.users(id) on delete cascade
  title       text not null default 'New chat'
  created_at  timestamptz not null default now()
  updated_at  timestamptz not null default now()

messages
  id               uuid pk default gen_random_uuid()
  conversation_id  uuid not null references conversations(id) on delete cascade
  role             text not null check (role in ('user','assistant'))
  content          text not null
  created_at       timestamptz not null default now()
```

- **RLS enabled on both tables** — the real security boundary. Policies: a row is visible/writable only when its owning conversation's `user_id = auth.uid()` (messages check via a subquery/join to `conversations`).
- **Indexes:** `messages(conversation_id, created_at)`; `conversations(user_id, updated_at desc)`.
- `content` is plain `text`, including large workflow-JSON assistant replies (acceptable).

## Section 2 — Auth on the API (Bearer token)

- Client attaches the Supabase access token as `Authorization: Bearer <token>` on every call to the new/changed routes.
- Server helper `src/lib/auth.ts` → `getAuth(req)`:
  - Extracts the bearer token; returns `null` if missing.
  - Builds a request-scoped Supabase client using the **anon** key with `global.headers.Authorization` set to the token, so **RLS is enforced** on all queries.
  - Verifies the token via `db.auth.getUser(token)`; returns `{ userId, db }` or `null`.
- Routes return `401` when `getAuth` is `null`. The service-role admin client is **not** used for chat data (RLS must apply).

## Section 3 — API surface

All routes call `getAuth` first.

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/conversations` | GET | list user's conversations (id, title, updated_at), newest first |
| `/api/conversations` | POST | create a conversation; body `{ title? }`; returns the row |
| `/api/conversations/[id]` | GET | return the conversation's messages in order |
| `/api/conversations/[id]` | DELETE | delete the conversation (cascades messages) |
| `/api/chat` | POST | **changed contract**: `{ conversationId, content }` |

`/api/chat` new behavior (single server-side write path):
1. `getAuth` → 401 if unauthenticated.
2. Validate `conversationId` (non-empty string) and `content` (non-empty string).
3. `checkRateLimit(userId)` → 429 with message if exceeded.
4. Confirm the conversation exists for this user (RLS scoped select) → 404 if not.
5. Load recent history (Redis cache → fallback Postgres, see Section 4).
6. Call `geminiChat([SYSTEM, ...history, { role:'user', content }])` (existing prompt/contract unchanged).
7. Persist the user message and the assistant reply to Postgres; bump `conversations.updated_at`.
8. Update the Redis recent-cache (push both turns, trim to last 20).
9. Return `{ reply }` (same response shape the client already parses).

## Section 4 — Redis (`ioredis`, `REDIS_URL`)

`src/lib/redis.ts`: lazy singleton `getRedis()` returning `null` when `REDIS_URL` is unset; an `error` handler is attached so connection failures never crash the process (callers treat Redis as optional).

**#1 Rate limiting — `src/lib/rateLimit.ts` → `checkRateLimit(userId)`**
- Replaces the in-memory counter in `gemini.ts` (which is removed from `generate()`).
- Two layered Redis counters with TTLs (`INCR` + `EXPIRE` on first hit):
  - **Global** key `rl:global:min` / `:day` — protects the shared Gemini API key's quota across all users/instances.
  - **Per-user** key `rl:user:{userId}:min` / `:day` — stops a single user hogging.
- Limits are constants (defaults mirror the current Gemini free-tier: 5/min, 20/day), overridable via env.
- **Fails open**: if Redis is absent or errors, returns allowed (chat must keep working). Returns `{ ok, message? }`.
- `/api/chat` keys by `userId`. `/api/generate-workflow` and `/api/explain-error` (still unauthenticated) key by client IP via the same helper, so they remain protected and now actually work across instances.

**#2 Recent-message hot cache**
- Key `conv:{conversationId}:recent` — a Redis list of JSON-encoded `{ role, content }`, capped at the last 20 turns (`LTRIM`), with a TTL (e.g. 1 day).
- Read path: `LRANGE` → parse. On miss (empty), load the last 20 from Postgres, `RPUSH` to repopulate, set TTL.
- Write path: after persisting to Postgres, `RPUSH` the new user+assistant turns and `LTRIM` to 20.
- Always a cache: a Redis miss/error falls back to Postgres transparently.

## Section 5 — Frontend (`src/app/dashboard/workflows/page.tsx`)

- New state: `conversations` (sidebar metadata), `activeId`, alongside existing `messages`.
- A helper `authFetch(path, init)` reads the session token from `getSupabase().auth.getSession()` and sets the `Authorization` header.
- On mount: `GET /api/conversations` → populate sidebar (do not auto-open a chat).
- **Sidebar** (new left column within the page): conversation list (title + relative time), "New chat" button, per-item delete. Built with existing conventions (Base UI/lucide/`cn`/tokens).
- `selectConversation(id)`: `GET /api/conversations/[id]` → set messages, set `activeId`.
- `newChat()`: clear `activeId` and `messages` → shows the existing welcome view.
- `send(text)`:
  - If no `activeId`, first `POST /api/conversations` with a title derived from the first ~60 chars of the message; set `activeId`; prepend to the sidebar list.
  - `POST /api/chat` with `{ conversationId: activeId, content }` (auth header).
  - Render optimistically and parse the reply exactly as today (file-segment splitting, `velocity_last_workflow` localStorage write preserved).
  - Bump the conversation to the top of the sidebar.
- Preserve all existing helpers/components: `splitContent`, `CodeBlock`, `RichText`, `MessageContent`, `CHIPS`, `Composer`, welcome + chat views.

## Environment variables

Add to `.env` (and the prod server):
- `REDIS_URL` — e.g. `redis://localhost:6379` locally / the managed Redis URL in prod.

Existing (unchanged): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.

## Dependencies

- Add `ioredis`.

## Known limitations

- On the Gemini **free tier**, the API key has a global quota; the global Redis limiter respects it, but a paid key is needed before per-user limits are the binding constraint.
- Bearer-token auth is an interim measure; the broader cookie/middleware auth hardening from the code review remains a separate task.
