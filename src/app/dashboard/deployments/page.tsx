"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, ExternalLink, CircleCheck, CircleX } from "lucide-react";
import Link from "next/link";

import { getSupabase } from "@/lib/supabase";

type Deployment = {
  id: string;
  name: string;
  n8n_workflow_id: string;
  active: boolean;
  deployed_at: string;
  connection: { id: string; name: string; base_url: string } | null;
};
type Status =
  | {
      active: boolean;
      lastRunAt: string | null;
      counts: { success: number; error: number; running: number };
      recent: { id: string; status: string; startedAt: string | null }[];
    }
  | { unreachable: true; message: string };

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { ...init, headers });
}

export default function DeploymentsPage() {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const res = await authFetch("/api/deployments");
      const json = await res.json();
      const list: Deployment[] = res.ok ? json.deployments ?? [] : [];
      setDeployments(list);
      await Promise.all(
        list.map(async (d) => {
          try {
            const r = await authFetch(`/api/deployments/${d.id}/status`);
            const s = await r.json();
            setStatuses((prev) => ({ ...prev, [d.id]: s }));
          } catch {
            setStatuses((prev) => ({
              ...prev,
              [d.id]: { unreachable: true, message: "Unreachable" },
            }));
          }
        }),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
            Deployments
          </h1>
          <p className="mt-1 text-sm text-muted-foreground font-body">
            Status and recent runs for workflows you&apos;ve deployed to n8n.
          </p>
        </div>
        <button
          onClick={() => {
            setLoading(true);
            void load();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {loading && deployments.length === 0 ? (
        <p className="mt-8 flex items-center gap-2 text-sm text-muted-foreground font-body">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : deployments.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground font-body">
          No deployments yet. Deploy a workflow from the Workflows chat.
        </p>
      ) : (
        <div className="mt-6 flex flex-col gap-3">
          {deployments.map((d) => {
            const s = statuses[d.id];
            const unreachable = s && "unreachable" in s;
            return (
              <div key={d.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground font-body">
                      {d.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground font-body">
                      {d.connection?.name ?? "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {s && !unreachable && (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-body">
                          <CircleCheck className="h-3.5 w-3.5" />
                          {(s as { counts: { success: number } }).counts.success}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-red-500 font-body">
                          <CircleX className="h-3.5 w-3.5" />
                          {(s as { counts: { error: number } }).counts.error}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-body ${
                            (s as { active: boolean }).active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {(s as { active: boolean }).active ? "Active" : "Inactive"}
                        </span>
                      </>
                    )}
                    {unreachable && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground font-body">
                        Unreachable
                      </span>
                    )}
                    {!s && (
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    )}
                    {d.connection && (
                      <Link
                        href={`${d.connection.base_url}/workflow/${d.n8n_workflow_id}`}
                        target="_blank"
                        className="text-muted-foreground hover:text-foreground"
                        title="Open in n8n"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
