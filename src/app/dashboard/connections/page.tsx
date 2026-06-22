"use client";

import { useEffect, useState } from "react";
import { Check, Plug, Loader2, ExternalLink, Server, Trash2 } from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type Conn = {
  name: string;
  category: string;
  credential: string;
  guide: string;
};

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
          <div className="flex items-center gap-3 sm:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plug className="h-4 w-4" />
              )}
              {saving ? "Testing…" : "Test & save"}
            </button>
            {connError && (
              <span className="text-sm text-red-500 font-body">{connError}</span>
            )}
          </div>
        </form>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {instances.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground font-body">
                  {c.name}
                </p>
                <p className="truncate text-xs text-muted-foreground font-body">
                  {c.base_url}
                </p>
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
            <p className="text-sm text-muted-foreground font-body">
              No instances connected yet.
            </p>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground font-body">
            Service credentials
          </h2>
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
              <h3 className="mt-3 text-base font-semibold text-foreground font-body">
                {s.name}
              </h3>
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
