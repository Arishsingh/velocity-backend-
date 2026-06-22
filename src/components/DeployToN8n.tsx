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
            <h3 className="text-base font-semibold text-foreground font-body">
              Deploy to n8n
            </h3>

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
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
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
