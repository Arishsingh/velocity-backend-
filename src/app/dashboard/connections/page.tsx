"use client";

import { useEffect, useState } from "react";
import { Check, Plug, Loader2, Server, Trash2, KeyRound } from "lucide-react";

import { getSupabase } from "@/lib/supabase";
import { SERVICES, oauthProviderFor, type ServiceDef } from "@/lib/providers";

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

export default function ConnectionsPage() {
  // --- n8n instances (built earlier) ---
  const [instances, setInstances] = useState<N8nConn[]>([]);
  const [form, setForm] = useState({ name: "", baseUrl: "", apiKey: "" });
  const [saving, setSaving] = useState(false);
  const [connError, setConnError] = useState("");

  // --- service connections ---
  const [connected, setConnected] = useState<Set<string>>(new Set());
  const [oauthConfigured, setOauthConfigured] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  // Initialize from the OAuth callback result in the URL (client-only mount).
  const [notice, setNotice] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected")) return `Connected ${params.get("connected")}.`;
    if (params.get("error")) return `Connection failed: ${params.get("error")}`;
    return "";
  });

  // Secret modal (api_key / connection_string)
  const [secretModal, setSecretModal] = useState<ServiceDef | null>(null);
  const [secretValue, setSecretValue] = useState("");
  // OAuth configure modal (bring-your-own-app)
  const [configModal, setConfigModal] = useState<{
    provider: string;
    service: string;
  } | null>(null);
  const [configForm, setConfigForm] = useState({ clientId: "", clientSecret: "" });
  const [modalError, setModalError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const res = await authFetch("/api/connections/n8n");
        const json = await res.json();
        if (res.ok) setInstances(json.connections ?? []);
      } catch {
        // leave empty
      }
      try {
        const res = await authFetch("/api/connections/services");
        const json = await res.json();
        if (res.ok) {
          setConnected(
            new Set((json.services ?? []).map((s: { service: string }) => s.service)),
          );
          setOauthConfigured(new Set(json.oauthConfigured ?? []));
        }
      } catch {
        // leave empty
      }
    })();
    // Clear the OAuth result params from the URL (notice was read at init).
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") || params.get("error")) {
      window.history.replaceState({}, "", "/dashboard/connections");
    }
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
      if (!res.ok) setConnError(json.error ?? "Could not connect.");
      else {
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
      // optimistic
    }
    setInstances((list) => list.filter((c) => c.id !== id));
  }

  // --- service handlers ---
  function startConnect(svc: ServiceDef) {
    setModalError("");
    if (svc.kind === "api_key" || svc.kind === "connection_string") {
      setSecretValue("");
      setSecretModal(svc);
    } else if (svc.kind === "oauth") {
      const provider = oauthProviderFor(svc.id)!;
      if (oauthConfigured.has(provider)) {
        redirectToOAuth(svc.id);
      } else {
        setConfigForm({ clientId: "", clientSecret: "" });
        setConfigModal({ provider, service: svc.id });
      }
    }
  }

  async function redirectToOAuth(service: string) {
    setBusy(service);
    try {
      const res = await authFetch("/api/connections/oauth/start", {
        method: "POST",
        body: JSON.stringify({ service }),
      });
      const json = await res.json();
      if (res.ok && json.authorizeUrl) {
        window.location.assign(json.authorizeUrl);
      } else {
        setNotice(json.error ?? "Could not start the connection.");
        setBusy(null);
      }
    } catch {
      setNotice("Network error. Try again.");
      setBusy(null);
    }
  }

  async function saveSecret(e: React.FormEvent) {
    e.preventDefault();
    if (!secretModal) return;
    setModalError("");
    setBusy(secretModal.id);
    try {
      const res = await authFetch("/api/connections/services", {
        method: "POST",
        body: JSON.stringify({ service: secretModal.id, secret: secretValue }),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error ?? "Could not save.");
      } else {
        setConnected((s) => new Set(s).add(secretModal.id));
        setSecretModal(null);
      }
    } catch {
      setModalError("Network error. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!configModal) return;
    setModalError("");
    try {
      const res = await authFetch("/api/connections/oauth-config", {
        method: "POST",
        body: JSON.stringify({
          provider: configModal.provider,
          clientId: configForm.clientId,
          clientSecret: configForm.clientSecret,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setModalError(json.error ?? "Could not save.");
        return;
      }
      setOauthConfigured((s) => new Set(s).add(configModal.provider));
      const service = configModal.service;
      setConfigModal(null);
      redirectToOAuth(service);
    } catch {
      setModalError("Network error. Try again.");
    }
  }

  async function disconnect(service: string) {
    setBusy(service);
    try {
      await authFetch(`/api/connections/services/${service}`, { method: "DELETE" });
    } catch {
      // optimistic
    }
    setConnected((s) => {
      const next = new Set(s);
      next.delete(service);
      return next;
    });
    setBusy(null);
  }

  const redirectUri =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/connections/oauth/callback`
      : "";

  return (
    <div className="px-6 py-6 md:px-8">
      {/* n8n instances */}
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

      {/* Service credentials */}
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground font-body">
          Service credentials
        </h2>
        <p className="mt-1 text-sm text-muted-foreground font-body">
          Securely store the credentials your automations use. Secrets are
          encrypted before they touch the database.
        </p>
        {notice && (
          <p className="mt-2 text-sm text-foreground font-body">{notice}</p>
        )}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map((s) => {
          const isConnected = connected.has(s.id);
          const isBusy = busy === s.id;
          const credLabel =
            s.kind === "oauth"
              ? "OAuth"
              : s.kind === "api_key"
                ? "API key"
                : s.kind === "connection_string"
                  ? "Connection string"
                  : "None";
          return (
            <div
              key={s.id}
              className="flex flex-col rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-sm font-semibold text-foreground font-body">
                  {s.name.slice(0, 2)}
                </span>
                <span className="text-[0.65rem] uppercase tracking-wide text-muted-foreground font-body">
                  {credLabel}
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-foreground font-body">
                {s.name}
              </h3>
              <p className="text-xs text-muted-foreground font-body">{s.category}</p>
              <p className="mt-2 flex-1 text-xs leading-relaxed text-muted-foreground font-body">
                {s.guide}
              </p>

              {s.kind === "none" ? (
                <span className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-muted px-4 py-2 text-sm font-medium text-muted-foreground font-body">
                  No setup needed
                </span>
              ) : isConnected ? (
                <button
                  onClick={() => disconnect(s.id)}
                  disabled={isBusy}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-60 font-body"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Connected · Disconnect
                </button>
              ) : (
                <button
                  onClick={() => startConnect(s)}
                  disabled={isBusy}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : s.kind === "oauth" ? (
                    <Plug className="h-4 w-4" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  Connect
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Secret modal (api_key / connection_string) */}
      {secretModal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onClick={() => setSecretModal(null)}
        >
          <form
            onSubmit={saveSecret}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5"
          >
            <h3 className="text-base font-semibold text-foreground font-body">
              Connect {secretModal.name}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground font-body">
              {secretModal.guide}
            </p>
            <input
              autoFocus
              type="password"
              placeholder={secretModal.secretLabel ?? "Secret"}
              value={secretValue}
              onChange={(e) => setSecretValue(e.target.value)}
              className="mt-4 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
            />
            {modalError && (
              <p className="mt-2 text-sm text-red-500 font-body">{modalError}</p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSecretModal(null)}
                className="rounded-full px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted font-body"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy === secretModal.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
              >
                {busy === secretModal.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OAuth configure modal (bring-your-own-app) */}
      {configModal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
          onClick={() => setConfigModal(null)}
        >
          <form
            onSubmit={saveConfig}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-5"
          >
            <h3 className="text-base font-semibold text-foreground font-body">
              Configure {configModal.provider} OAuth
            </h3>
            <p className="mt-1 text-xs text-muted-foreground font-body">
              Register an OAuth app with {configModal.provider} and paste its
              credentials. Add this exact redirect URI to the app:
            </p>
            <code className="mt-2 block break-all rounded-lg border border-border bg-background p-2 text-xs text-foreground font-mono">
              {redirectUri}
            </code>
            <input
              autoFocus
              placeholder="Client ID"
              value={configForm.clientId}
              onChange={(e) =>
                setConfigForm((f) => ({ ...f, clientId: e.target.value }))
              }
              className="mt-3 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
            />
            <input
              type="password"
              placeholder="Client Secret"
              value={configForm.clientSecret}
              onChange={(e) =>
                setConfigForm((f) => ({ ...f, clientSecret: e.target.value }))
              }
              className="mt-2 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-ring font-body"
            />
            {modalError && (
              <p className="mt-2 text-sm text-red-500 font-body">{modalError}</p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfigModal(null)}
                className="rounded-full px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted font-body"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
              >
                <Plug className="h-4 w-4" />
                Save &amp; connect
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
