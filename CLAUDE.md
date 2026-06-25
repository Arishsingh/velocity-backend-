# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Critical: Next.js version

This repo uses **Next.js 16** with **React 19**. APIs and conventions differ from older versions. Before writing Next.js-specific code, read the relevant guide in `node_modules/next/dist/docs/` — do not rely on memorized Next.js patterns. Heed deprecation notices.

## Commands

```bash
npm run dev      # Start dev server (http://localhost:3000)
npm run build    # Production build
npm run start    # Serve the production build
npm run lint     # ESLint (eslint-config-next, flat config)
```

There is no test runner configured.

## Architecture

Velocity is an n8n-focused automation product with three surfaces, all in one Next.js App Router app:

1. **Marketing landing page** (`src/app/page.tsx`) — composed from section components in `src/components/` (`Navbar`, `Hero`, `Features`, `Composer`, `FAQ`, `IntroDesktop`, `Footer`). Add new sections as components and compose them in `page.tsx` rather than inlining markup.
2. **Auth** (`src/app/login/page.tsx`) — a single email+password screen backed by **Supabase**.
3. **Gated dashboard** (`src/app/dashboard/`) — the signed-in product UI, with a shared `layout.tsx`, `TopNav`/`FloatingRail` chrome (a top nav bar of route pills plus a floating left utility rail), and one route per feature.

### Auth flow (Supabase)

- Two client factories in `src/lib/`: `getSupabase()` (browser, anon key — `supabase.ts`) and `getSupabaseAdmin()` (server-only, service-role key — `supabaseAdmin.ts`). **Both return `null` when their env vars are missing** — every caller must null-check and degrade gracefully (the codebase shows a "not configured" message rather than crashing). Never import `supabaseAdmin.ts` into a Client Component.
- The login page (`login/page.tsx`) does sign-in-or-create in one step: it tries `signInWithPassword`, and on failure POSTs to `/api/signup`, which uses the **admin** client to create (or reset the password of) the user with `email_confirm: true`, then retries sign-in. There is no separate signup screen.
- `dashboard/layout.tsx` is a Client Component that gates the whole `/dashboard` subtree: it subscribes to `onAuthStateChange` and `router.replace("/login")` when there's no session. The route label map (`LABELS`) drives the breadcrumb.

### AI workflow generation (Gemini → n8n)

The product's core feature is generating importable **n8n** workflow JSON from natural language. All AI calls go through `src/lib/gemini.ts`, a thin wrapper over the Google Generative Language REST API (raw `fetch`, **not** an SDK) with an in-memory RPM/RPD rate limiter. Note: `@anthropic-ai/sdk` is in `package.json` but **unused** — the live model is Gemini (`GEMINI_MODEL` in `gemini.ts`). `hasGemini()` gates every AI route; routes return a "not configured" 500 when `GEMINI_API_KEY` is absent.

API routes under `src/app/api/` (all `export const maxDuration = 60`):
- `chat` — conversational copilot; `geminiChat()`. Its `SYSTEM` prompt is the contract for the n8n export shape (node/connection structure, sticky notes, `parameters: {}` rule). Used by `dashboard/workflows`.
- `generate-workflow` — structured one-shot generation; `geminiJson()` → JSON parsed via the local `extractJson()` helper. Used by `dashboard/ai-assistant`.
- `explain-error` — paste an n8n error log, get cause/fix/patch JSON. Used by `dashboard/ai-assistant`.
- `templates` + `templates/[id]` — **proxy** to the public `api.n8n.io` template library (no AI), with `revalidate: 3600`. Used by `dashboard/templates`.
- `signup` — Supabase admin user provisioning (see auth flow above).

**When editing the n8n output shape, keep the `chat` and `generate-workflow` SYSTEM prompts in sync** — they encode the same n8n schema rules and will drift apart otherwise.

### Dashboard data

Most dashboard pages render **mock data** from `src/lib/dashboardData.ts` (`STATS`, `TREND`, `REVENUE`, `EXECUTIONS`), not a real backend. Several routes (`billing`, `monitoring`, `team`, `integrations`, `settings`, `help`, `logs`) are intentional stubs rendering `<ComingSoon />`. Only `workflows`, `ai-assistant`, and `templates` are wired to live API routes. Don't assume a page is functional just because the route exists.

### UI conventions

- **UI primitives** live in `src/components/ui/` and are built on **Base UI** (`@base-ui/react`), not Radix. They use `class-variance-authority` (`cva`) for variants and the `cn()` helper from `src/lib/utils.ts` (clsx + tailwind-merge) to merge classes. Follow the `button.tsx` pattern when adding primitives: `cva` for variants, `data-slot` attributes, forward `...props` to the Base UI primitive.
- **shadcn** is configured (`components.json`, style `base-nova`, base color `neutral`, lucide icons) and generates into the aliases below. The registry targets Base UI, which is why primitives import from `@base-ui/react`.
- **Animation** uses `motion` (Motion / Framer Motion v12), imported from `motion/react`. See the design skill below for the project's animation conventions.

### Environment variables

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (browser), `SUPABASE_SERVICE_ROLE_KEY` (server only — never expose), `GEMINI_API_KEY` (server only). All read directly from `process.env`; there is no central config module. Set them in `.env.local`.

## Styling

- **Tailwind v4**, configured entirely in CSS via `src/app/globals.css` (no `tailwind.config.js`). Theme tokens, colors, and the radius scale are defined with `@theme` / `@theme inline` and CSS variables in `:root`.
- Design tokens use semantic HSL CSS variables (`--background`, `--primary`, `--accent`, etc.). Use the Tailwind classes that map to them (`bg-background`, `text-foreground`, `bg-primary`) rather than hardcoded colors, so theming stays consistent.
- Fonts (all loaded via one Google Fonts `@import` in `globals.css`, exposed as Tailwind families): `--font-display` Instrument Serif → `font-heading` (headings); `--font-body` Inter → default/`font-body`; `--font-tech` Sora → `font-tech` (the Velocity wordmark/UI accents); `--font-mono` JetBrains Mono → `font-mono` (code/logs).

## Path aliases

`@/*` → `src/*`. Component aliases (from `components.json`): `@/components`, `@/components/ui`, `@/lib`, `@/lib/utils`, `@/hooks`.

## Design skill

`skill/design/SKILL.md` (`emil-design-eng`) encodes the project's UI polish and animation philosophy — easing curves, durations, when *not* to animate, performance rules (animate only `transform`/`opacity`), and a required Before/After table format for UI reviews. Consult it when building or reviewing interactive UI and animations.
