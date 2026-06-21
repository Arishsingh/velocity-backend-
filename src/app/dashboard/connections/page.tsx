"use client";

import { useState } from "react";
import { Check, Plug, Loader2, ExternalLink } from "lucide-react";

type Conn = {
  name: string;
  category: string;
  credential: string;
  guide: string;
};

const SERVICES: Conn[] = [
  { name: "Gmail", category: "Email", credential: "OAuth", guide: "Sign in with Google and grant Velocity read/send access." },
  { name: "Slack", category: "Chat", credential: "OAuth", guide: "Authorize the Velocity app in your Slack workspace." },
  { name: "Google Sheets", category: "Spreadsheets", credential: "OAuth", guide: "Sign in with Google and pick the spreadsheets to share." },
  { name: "Notion", category: "Docs", credential: "API key", guide: "Create an internal integration and paste its secret." },
  { name: "Stripe", category: "Payments", credential: "API key", guide: "Copy a restricted API key from the Stripe dashboard." },
  { name: "GitHub", category: "Dev", credential: "OAuth", guide: "Authorize Velocity and choose the repos to expose." },
  { name: "HTTP / Webhook", category: "Generic", credential: "None", guide: "No credential needed — point a webhook at your flow." },
  { name: "Postgres", category: "Database", credential: "Connection string", guide: "Paste a read-only connection string." },
];

export default function ConnectionsPage() {
  const [connected, setConnected] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState<string | null>(null);

  function connect(name: string) {
    if (connected[name] || pending) return;
    setPending(name);
    setTimeout(() => {
      setConnected((c) => ({ ...c, [name]: true }));
      setPending(null);
    }, 900);
  }

  const count = Object.values(connected).filter(Boolean).length;

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
            Connections
          </h1>
          <p className="mt-1 text-sm text-muted-foreground font-body">
            One-click connections — Velocity walks you through each credential
            so you never hunt for an API key.
          </p>
        </div>
        <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground font-body">
          {count} of {SERVICES.length} connected
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map((s) => {
          const isConnected = connected[s.name];
          const isPending = pending === s.name;
          return (
            <div
              key={s.name}
              className="flex flex-col rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-sm font-semibold text-foreground font-body">
                  {s.name.slice(0, 2)}
                </span>
                <span className="text-[0.65rem] uppercase tracking-wide text-muted-foreground font-body">
                  {s.credential}
                </span>
              </div>
              <h2 className="mt-3 text-base font-semibold text-foreground font-body">
                {s.name}
              </h2>
              <p className="text-xs text-muted-foreground font-body">
                {s.category}
              </p>
              <p className="mt-2 flex-1 text-xs leading-relaxed text-muted-foreground font-body">
                {s.guide}
              </p>

              <button
                onClick={() => connect(s.name)}
                disabled={isConnected || isPending}
                className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors font-body ${
                  isConnected
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                }`}
              >
                {isConnected ? (
                  <>
                    <Check className="h-4 w-4" />
                    Connected
                  </>
                ) : isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Connecting…
                  </>
                ) : s.credential === "None" ? (
                  <>
                    <ExternalLink className="h-4 w-4" />
                    Set up
                  </>
                ) : (
                  <>
                    <Plug className="h-4 w-4" />
                    Connect
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
