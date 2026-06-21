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

Velocity is a single-page marketing site (App Router) for an automation product. The page is composed in `src/app/page.tsx` from section components in `src/components/` (`Navbar`, `Hero`, `DashboardPreview`). Add new sections as components and compose them in `page.tsx` rather than inlining markup.

- **UI primitives** live in `src/components/ui/` and are built on **Base UI** (`@base-ui/react`), not Radix. They use `class-variance-authority` (`cva`) for variants and the `cn()` helper from `src/lib/utils.ts` (clsx + tailwind-merge) to merge classes. Follow the `button.tsx` pattern when adding primitives: `cva` for variants, `data-slot` attributes, forward `...props` to the Base UI primitive.
- **shadcn** is configured (`components.json`, style `base-nova`, base color `neutral`, lucide icons) and generates into the aliases below. The registry targets Base UI, which is why primitives import from `@base-ui/react`.
- **Animation** uses `motion` (Motion / Framer Motion v12). See the design skill below for the project's animation conventions.

## Styling

- **Tailwind v4**, configured entirely in CSS via `src/app/globals.css` (no `tailwind.config.js`). Theme tokens, colors, and the radius scale are defined with `@theme` / `@theme inline` and CSS variables in `:root`.
- Design tokens use semantic HSL CSS variables (`--background`, `--primary`, `--accent`, etc.). Use the Tailwind classes that map to them (`bg-background`, `text-foreground`, `bg-primary`) rather than hardcoded colors, so theming stays consistent.
- Fonts: `--font-display` (Instrument Serif, mapped to `font-heading`) for headings, `--font-body` (Inter) for body text. Loaded via Google Fonts `@import` in `globals.css`.

## Path aliases

`@/*` → `src/*`. Component aliases (from `components.json`): `@/components`, `@/components/ui`, `@/lib`, `@/lib/utils`, `@/hooks`.

## Design skill

`skill/design/SKILL.md` (`emil-design-eng`) encodes the project's UI polish and animation philosophy — easing curves, durations, when *not* to animate, performance rules (animate only `transform`/`opacity`), and a required Before/After table format for UI reviews. Consult it when building or reviewing interactive UI and animations.
