"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Loader2,
  Upload,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Wrench,
  Trash2,
} from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type Severity = "error" | "warning";
type Status = "error" | "warning" | "healthy";

type Issue = {
  node?: string | null;
  nodeType?: string | null;
  severity?: Severity;
  cause?: string;
  fix?: string;
  patch?: string | null;
};

type Analysis = {
  status?: Status;
  summary?: string;
  issues?: Issue[];
};

const STATUS_META: Record<
  Status,
  { label: string; className: string; Icon: typeof Activity }
> = {
  error: {
    label: "Errors found",
    className: "bg-red-500/10 text-red-500 border-red-500/30",
    Icon: XCircle,
  },
  warning: {
    label: "Needs attention",
    className: "bg-amber-500/10 text-amber-500 border-amber-500/30",
    Icon: AlertTriangle,
  },
  healthy: {
    label: "Healthy",
    className: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
    Icon: CheckCircle2,
  },
};

// Persist the Monitoring page's own input + result so they survive navigating
// away and back.
const STORAGE_WF = "velocity_monitoring_workflow";
const STORAGE_ANALYSIS = "velocity_monitoring_analysis";

// Attaches the Supabase access token so /api/conversations can identify the user.
async function authFetch(path: string): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { headers });
}

// Pull the most recent workflow JSON out of a conversation's assistant
// messages (workflows are emitted as fenced ``` code blocks).
function extractWorkflowJson(
  messages: { role: string; content: string }[],
): string | null {
  const fence = /```(?:\w*)\n?([\s\S]*?)```/g;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    let match: RegExpExecArray | null;
    let found: string | null = null;
    fence.lastIndex = 0;
    while ((match = fence.exec(m.content))) {
      const code = match[1].trim();
      if (/^[[{]/.test(code)) found = code; // keep the last JSON-ish block
    }
    if (found) return found;
  }
  return null;
}

export default function MonitoringPage() {
  const [workflow, setWorkflow] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [dragging, setDragging] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Restore a previously saved Monitoring session, falling back to the most
  // recently generated/opened workflow when there's nothing saved here yet.
  // Deferred to a post-mount tick to avoid SSR/hydration mismatch.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const savedWf = localStorage.getItem(STORAGE_WF);
        const lastWf = localStorage.getItem("velocity_last_workflow");
        const wf = savedWf ?? lastWf;
        if (wf) setWorkflow(wf);

        const savedAnalysis = localStorage.getItem(STORAGE_ANALYSIS);
        if (savedAnalysis) setAnalysis(JSON.parse(savedAnalysis));
      } catch {
        // ignore storage / parse errors
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(id);
  }, []);

  // Save the input as it changes (after the initial restore).
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (workflow) localStorage.setItem(STORAGE_WF, workflow);
      else localStorage.removeItem(STORAGE_WF);
    } catch {
      // ignore storage errors
    }
  }, [workflow, hydrated]);

  // Save the analysis result so it's still there when you return.
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (analysis) localStorage.setItem(STORAGE_ANALYSIS, JSON.stringify(analysis));
      else localStorage.removeItem(STORAGE_ANALYSIS);
    } catch {
      // ignore storage errors
    }
  }, [analysis, hydrated]);

  function loadFile(file: File) {
    file.text().then(setWorkflow);
  }

  function clearAll() {
    setWorkflow("");
    setAnalysis(null);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  }

  function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  }

  // Load a workflow dragged from the "My workflows" bell into the textarea.
  async function loadFromConversation(id: string) {
    setError("");
    try {
      const res = await authFetch(`/api/conversations/${id}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not load that workflow.");
        return;
      }
      const wf = extractWorkflowJson(json.messages ?? []);
      if (wf) setWorkflow(wf);
      else setError("That workflow has no JSON to analyze yet.");
    } catch {
      setError("Network error loading the workflow.");
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const convId = e.dataTransfer.getData("application/x-velocity-conversation");
    if (convId) {
      void loadFromConversation(convId);
      return;
    }
    const file = e.dataTransfer.files?.[0];
    if (file) loadFile(file);
  }

  function onDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragging(true);
  }

  function onDragLeave(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
  }

  async function analyze() {
    if (!workflow.trim() || loading) return;
    setLoading(true);
    setError("");
    setAnalysis(null);
    try {
      const res = await fetch("/api/analyze-workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflow }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error ?? "Analysis failed.");
      else setAnalysis(json);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const status: Status = analysis?.status ?? "healthy";
  const meta = STATUS_META[status];
  const issues = analysis?.issues ?? [];

  return (
    <div className="px-6 py-6 md:px-8 lg:flex lg:h-full lg:flex-col lg:overflow-hidden">
      <div className="flex items-center gap-2">
        <Activity className="h-5 w-5 text-foreground" />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
          Monitoring
        </h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground font-body">
        Paste a workflow that&apos;s failing and Velocity pinpoints which node
        broke, why, and how to fix it.
      </p>

      <div className="mt-6 grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
        {/* Input */}
        <div className="flex flex-col gap-3 lg:min-h-0">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground font-body">
              Workflow JSON
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInput.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-card hover:text-foreground font-body"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload
              </button>
              {(workflow || analysis || error) && (
                <button
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 font-body"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              onChange={onUpload}
              className="hidden"
            />
          </div>
          <div
            className="relative lg:min-h-0 lg:flex-1"
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
          >
            <textarea
              value={workflow}
              onChange={(e) => setWorkflow(e.target.value)}
              placeholder="Paste your n8n workflow JSON here, or drop a .json file…"
              rows={12}
              spellCheck={false}
              className={`w-full resize-none rounded-xl border bg-card p-4 font-mono text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring lg:h-full ${
                dragging ? "border-accent" : "border-border"
              }`}
            />
            {dragging && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-xl border-2 border-dashed border-accent bg-accent/10">
                <div className="flex flex-col items-center gap-2 text-center">
                  <Upload className="h-7 w-7 text-accent" />
                  <p className="text-sm font-medium text-foreground font-body">
                    Drop your workflow JSON to load it
                  </p>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={analyze}
            disabled={loading || !workflow.trim()}
            className="inline-flex items-center justify-center gap-2 self-start rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50 font-body"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing…
              </>
            ) : (
              <>
                <Activity className="h-4 w-4" />
                Analyze workflow
              </>
            )}
          </button>
        </div>

        {/* Results */}
        <div className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500 font-body">
              {error}
            </div>
          )}

          {!analysis && !error && (
            <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-border p-10 text-center">
              <div>
                <Activity className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium text-foreground font-body">
                  Health report will appear here
                </p>
                <p className="mt-1 text-sm text-muted-foreground font-body">
                  We&apos;ll list each failing node, the cause, and the fix.
                </p>
              </div>
            </div>
          )}

          {analysis && (
            <>
              <div
                className={`flex items-start gap-3 rounded-xl border p-4 ${meta.className}`}
              >
                <meta.Icon className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold font-body">{meta.label}</p>
                  {analysis.summary && (
                    <p className="mt-1 text-sm text-foreground/80 font-body">
                      {analysis.summary}
                    </p>
                  )}
                </div>
              </div>

              {issues.map((issue, i) => {
                const sev: Severity = issue.severity ?? "error";
                const isError = sev === "error";
                return (
                  <div
                    key={i}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center gap-2">
                      {isError ? (
                        <XCircle className="h-4 w-4 shrink-0 text-red-500" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                      )}
                      <span className="text-sm font-semibold text-foreground font-body">
                        {issue.node ?? "Workflow"}
                      </span>
                      {issue.nodeType && (
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.65rem] text-muted-foreground">
                          {issue.nodeType}
                        </span>
                      )}
                      <span
                        className={`ml-auto rounded-full px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide ${
                          isError
                            ? "bg-red-500/10 text-red-500"
                            : "bg-amber-500/10 text-amber-500"
                        } font-body`}
                      >
                        {sev}
                      </span>
                    </div>

                    {issue.cause && (
                      <div className="mt-3">
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground font-body">
                          Why it&apos;s failing
                        </p>
                        <p className="mt-1 text-sm leading-relaxed text-foreground font-body">
                          {issue.cause}
                        </p>
                      </div>
                    )}

                    {issue.fix && (
                      <div className="mt-3">
                        <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground font-body">
                          <Wrench className="h-3.5 w-3.5" />
                          How to fix it
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground font-body">
                          {issue.fix}
                        </p>
                      </div>
                    )}

                    {issue.patch && (
                      <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground">
                        {issue.patch}
                      </pre>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
