"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Loader2,
  Route,
  PlayCircle,
  BookOpen,
  ExternalLink,
  Wand2,
  Copy,
  Check,
  Trash2,
} from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type PlanApproach = {
  name?: string;
  bestFor?: string;
  steps?: string[];
  tradeoffs?: string;
  buildPrompt?: string;
};

type PlanResult = {
  summary?: string;
  approaches?: PlanApproach[];
  videoQueries?: string[];
  docTopics?: { title?: string; query?: string }[];
};

type DeployState = {
  tone: "ok" | "warn" | "error";
  message: string;
  workflowUrl?: string;
};

const PREFILL_KEY = "velocity_prefill_prompt";

// Persist the planner's input + result so they survive navigating away.
const STORAGE_IDEA = "velocity_planner_idea";
const STORAGE_PLAN = "velocity_planner_result";

// Build guaranteed-working reference links from the model's search phrases
// (we never let the model emit raw URLs — those would be hallucinated).
const ytSearch = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`n8n ${q}`)}`;
const docSearch = (q: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`site:docs.n8n.io ${q}`)}`;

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

export default function AIAssistantPage() {
  const router = useRouter();
  const [idea, setIdea] = useState("");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [deployingIdx, setDeployingIdx] = useState<number | null>(null);
  const [deployStates, setDeployStates] = useState<Record<number, DeployState>>(
    {},
  );

  function copyPrompt(text: string, idx: number) {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1500);
  }

  function clearAll() {
    setIdea("");
    setPlan(null);
    setPlanError("");
    setDeployStates({});
    setDeployingIdx(null);
  }

  function buildInWorkflows(text: string) {
    try {
      sessionStorage.setItem(PREFILL_KEY, text);
      localStorage.removeItem(PREFILL_KEY);
    } catch {
      // ignore storage errors
    }
    router.push("/dashboard/workflows");
  }

  // Restore a previously saved session. Deferred to a post-mount tick to avoid
  // SSR/hydration mismatch.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const savedIdea = localStorage.getItem(STORAGE_IDEA);
        if (savedIdea) setIdea(savedIdea);
        const savedPlan = localStorage.getItem(STORAGE_PLAN);
        if (savedPlan) setPlan(JSON.parse(savedPlan));
      } catch {
        // ignore storage / parse errors
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(id);
  }, []);

  // Save the input + result as they change (after the initial restore).
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (idea) localStorage.setItem(STORAGE_IDEA, idea);
      else localStorage.removeItem(STORAGE_IDEA);
    } catch {
      // ignore storage errors
    }
  }, [idea, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (plan) localStorage.setItem(STORAGE_PLAN, JSON.stringify(plan));
      else localStorage.removeItem(STORAGE_PLAN);
    } catch {
      // ignore storage errors
    }
  }, [plan, hydrated]);

  async function makePlan() {
    if (!idea.trim() || planLoading) return;
    setPlanLoading(true);
    setPlanError("");
    setPlan(null);
    setDeployStates({});
    setDeployingIdx(null);
    try {
      const res = await fetch("/api/plan-workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: idea }),
      });
      const json = await res.json();
      if (!res.ok) setPlanError(json.error ?? "Planning failed.");
      else setPlan(json);
    } catch {
      setPlanError("Network error. Try again.");
    } finally {
      setPlanLoading(false);
    }
  }

  async function deployToN8n(text: string, idx: number) {
    if (!text.trim() || deployingIdx !== null) return;

    setDeployingIdx(idx);
    setDeployStates((current) => {
      const next = { ...current };
      delete next[idx];
      return next;
    });

    try {
      const res = await authFetch("/api/deploy-to-n8n", {
        method: "POST",
        body: JSON.stringify({ prompt: text }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        workflowUrl?: string;
        activated?: boolean;
        activationError?: string;
      };

      if (!res.ok) {
        setDeployStates((current) => ({
          ...current,
          [idx]: {
            tone: "error",
            message: json.error ?? "Could not send the workflow to n8n.",
          },
        }));
        return;
      }

      const workflowUrl =
        typeof json.workflowUrl === "string" && json.workflowUrl
          ? json.workflowUrl
          : undefined;

      if (workflowUrl) {
        window.open(workflowUrl, "_blank", "noopener,noreferrer");
      }

      setDeployStates((current) => ({
        ...current,
        [idx]: json.activated
          ? {
              tone: "ok",
              message: "Workflow created and activated in n8n.",
              workflowUrl,
            }
          : {
              tone: "warn",
              message:
                typeof json.activationError === "string" &&
                json.activationError.trim()
                  ? `Workflow created in n8n, but activation needs attention: ${json.activationError}`
                  : "Workflow created in n8n. Open it there to finish setup.",
              workflowUrl,
            },
      }));
    } catch {
      setDeployStates((current) => ({
        ...current,
        [idx]: {
          tone: "error",
          message: "Network error. Try again.",
        },
      }));
    } finally {
      setDeployingIdx((current) => (current === idx ? null : current));
    }
  }

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-accent" />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
          Workflow Planner
        </h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground font-body">
        Describe your workflow idea and get step-by-step approaches, plus videos
        and docs to learn from.
      </p>

      <div className="mt-6 flex flex-col gap-6">
        {/* Input (full width) */}
        <div className="flex flex-col gap-3">
          <textarea
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            placeholder="Describe the workflow you want to build. e.g. Every morning, pull new rows from a Google Sheet, summarize them with AI, and send the summary to my team on Slack."
            rows={3}
            className="w-full resize-none rounded-xl border border-border bg-card p-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={makePlan}
              disabled={planLoading}
              className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
            >
              {planLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Route className="h-4 w-4" />
              )}
              {planLoading ? "Planning…" : "Plan my workflow"}
            </button>
            {(idea || plan) && !planLoading && (
              <button
                onClick={clearAll}
                className="inline-flex w-fit items-center gap-1.5 rounded-full border border-border px-4 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 font-body"
              >
                <Trash2 className="h-4 w-4" />
                Clear
              </button>
            )}
          </div>
          {planError && (
            <p className="text-sm text-red-500 font-body">{planError}</p>
          )}
        </div>

        {!plan && !planLoading && (
          <div className="grid place-items-center rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground font-body">
            Build steps, different approaches, and videos & docs to learn from
            will appear here.
          </div>
        )}

        {plan && (
          <>
            {plan.summary && (
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm text-foreground font-body">
                  {plan.summary}
                </p>
              </div>
            )}

            {/* Approaches (full width) */}
            <div className="flex flex-col gap-3">
                {plan.approaches && plan.approaches.length > 0 && (
                  <>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      Approaches
                    </h3>
                    {plan.approaches.map((a, i) => {
                      const deployState = deployStates[i];
                      const isDeploying = deployingIdx === i;

                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-border bg-card p-4"
                        >
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-sm font-semibold text-foreground font-body">
                            {a.name ?? `Approach ${i + 1}`}
                          </p>
                          {a.bestFor && (
                            <span className="shrink-0 text-xs text-muted-foreground font-body">
                              {a.bestFor}
                            </span>
                          )}
                        </div>
                        {a.steps && a.steps.length > 0 && (
                          <ol className="mt-3 flex flex-col gap-2">
                            {a.steps.map((s, j) => (
                              <li key={j} className="flex gap-3">
                                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted text-[0.7rem] font-medium text-foreground font-body">
                                  {j + 1}
                                </span>
                                <p className="text-sm text-foreground font-body">
                                  {s}
                                </p>
                              </li>
                            ))}
                          </ol>
                        )}
                        {a.tradeoffs && (
                          <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground font-body">
                            {a.tradeoffs}
                          </p>
                        )}

                        {a.buildPrompt && (
                          <div className="mt-3 border-t border-border pt-3">
                            <div className="flex items-center justify-between gap-3">
                              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                                <Wand2 className="h-3.5 w-3.5" />
                                Prompt to build this
                              </h4>
                              <button
                                onClick={() => copyPrompt(a.buildPrompt!, i)}
                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground font-body"
                              >
                                {copiedIdx === i ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                {copiedIdx === i ? "Copied" : "Copy"}
                              </button>
                            </div>
                            <p className="mt-2 whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-sm leading-relaxed text-foreground font-body">
                              {a.buildPrompt}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => buildInWorkflows(a.buildPrompt!)}
                                className="inline-flex w-fit items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted font-body"
                              >
                                <Wand2 className="h-4 w-4" />
                                Build in Workflows
                              </button>
                              <button
                                onClick={() => deployToN8n(a.buildPrompt!, i)}
                                disabled={isDeploying}
                                className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
                              >
                                {isDeploying ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <ExternalLink className="h-4 w-4" />
                                )}
                                {isDeploying
                                  ? "Sending to n8n…"
                                  : "Execute in n8n"}
                              </button>
                            </div>
                            {deployState && (
                              <div
                                className={`mt-2 text-xs font-body ${
                                  deployState.tone === "error"
                                    ? "text-red-500"
                                    : deployState.tone === "warn"
                                      ? "text-amber-600 dark:text-amber-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                }`}
                              >
                                <p>{deployState.message}</p>
                                {deployState.workflowUrl && (
                                  <a
                                    href={deployState.workflowUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mt-1 inline-flex items-center gap-1 underline underline-offset-4"
                                  >
                                    Open in n8n
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

            {/* Resources: videos & docs side by side */}
            <div className="grid gap-4 md:grid-cols-2">
                {plan.videoQueries && plan.videoQueries.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      <PlayCircle className="h-3.5 w-3.5" />
                      Videos to watch
                    </h3>
                    <div className="mt-3 flex flex-col gap-2">
                      {plan.videoQueries.map((q, i) => (
                        <a
                          key={i}
                          href={ytSearch(q)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
                        >
                          <span>{q}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {plan.docTopics && plan.docTopics.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      <BookOpen className="h-3.5 w-3.5" />
                      Docs to read
                    </h3>
                    <div className="mt-3 flex flex-col gap-2">
                      {plan.docTopics.map((d, i) => (
                        <a
                          key={i}
                          href={docSearch(d.query ?? d.title ?? "")}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
                        >
                          <span>{d.title ?? d.query}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
