<div align="center">

<img src="public/main.png" alt="Velocity" width="100%" />

<br />
<br />

# Velocity

### Builds Automations at the Speed of Thought

Describe your automation in plain English and Velocity generates complete n8n
workflows, connects services automatically, and helps you resolve errors before
they slow you down.

<br />

![n8n](https://img.shields.io/badge/n8n-EA4B71?style=flat&logo=n8n&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-D97757?style=flat&logo=anthropic&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js%2016-000000?style=flat&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React%2019-20232A?style=flat&logo=react&logoColor=61DAFB)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20v4-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat&logo=supabase&logoColor=white)

</div>

---

## ✨ Introduction

**Velocity** is an AI copilot for workflow automation. Instead of dragging nodes
around for hours, you simply describe what you want in plain English — and
Velocity builds, connects, and deploys complete automation workflows for you.

It's designed for modern teams who want to automate their busywork without
writing code: connect the tools you already use, let intelligent agents handle
the repetitive work, and focus on what actually moves the business forward.

## 🚀 What it does

- **Plain-English to workflow** — describe an automation and get a complete,
  production-ready n8n workflow.
- **Auto-connect your tools** — integrations are wired up automatically across
  databases, APIs, chat, email, and spreadsheets.
- **Self-healing runs** — Velocity monitors your workflows and helps you catch
  and resolve errors before they ship.
- **Built for teams** — reliable, repeatable automations that keep running while
  your team focuses on higher-value work.

## ⚙️ How it works

1. **Describe** — tell Velocity what you want to automate in plain language.
2. **Generate** — it produces a complete workflow and connects the required
   services automatically.
3. **Deploy** — run it without the usual setup complexity, with monitoring and
   error resolution built in.

## 🧩 Tech Stack

| Layer     | Tech                                                        |
| --------- | ---------------------------------------------------------- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack)    |
| UI        | React 19, [Base UI](https://base-ui.com), `motion`         |
| Styling   | Tailwind CSS v4 (CSS-first config), `cva`, `tailwind-merge` |
| Fonts     | Instrument Serif, Sora, Inter, JetBrains Mono              |
| Auth      | [Supabase](https://supabase.com) (email + password)        |
| Icons     | lucide-react                                                |

## 🏗️ Project Structure

```
src/
├── app/
│   ├── page.tsx            # Landing page (composes the sections below)
│   ├── login/page.tsx      # Login / sign-up with intro splash animation
│   ├── dashboard/page.tsx  # Protected dashboard (session-gated)
│   └── api/signup/route.ts # Server route: creates confirmed users
├── components/
│   ├── Navbar.tsx
│   ├── Hero.tsx
│   ├── Features.tsx        # "Why teams choose Velocity" bento grid
│   ├── FAQ.tsx             # Accordion of common questions
│   ├── IntroDesktop.tsx    # "Introducing Velocity" CTA
│   ├── Footer.tsx
│   └── DashboardPreview.tsx
└── lib/
    ├── supabase.ts         # Browser client (publishable key)
    ├── supabaseAdmin.ts    # Server-only admin client (secret key)
    └── utils.ts            # cn() helper
```

## 🔧 Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy the example file and fill in your Supabase project values:

```bash
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-secret-key   # server-only, never exposed to the browser
N8N_API_BASE_URL=https://your-n8n-host/api/v1
N8N_API_KEY=your-n8n-api-key
# Optional if your editor lives at a different base URL than the API:
# N8N_EDITOR_BASE_URL=https://your-n8n-host
```

> Find these in your Supabase dashboard → **Project Settings → API Keys**.
> Create the n8n API key in **Settings → n8n API** on your n8n instance.

### 3. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## 🔐 Authentication

Velocity uses Supabase for auth with an **email + password** flow:

- New users are created **already confirmed** via the server route
  (`/api/signup`) using the secret key — so signup goes straight to the
  dashboard with no confirmation email.
- The `/dashboard` route is session-protected and redirects to `/login` when
  signed out.
- Manage users in **Supabase → Authentication → Users**.

## 📜 Scripts

```bash
npm run dev      # Start the dev server
npm run build    # Production build
npm run start    # Serve the production build
npm run lint     # Lint with ESLint
```

---

<div align="center">

Built with ⚡ by the Velocity team.

</div>
