"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Wand2,
  Bug,
  Plug,
  Copy,
  Download,
  Loader2,
  Route,
  PlayCircle,
  BookOpen,
  ExternalLink,
} from "lucide-react";

type WorkflowResult = {
  name?: string;
  summary?: string;
  services?: { name: string; reason: string }[];
  steps?: { title: string; detail: string }[];
  workflow?: unknown;
};

type ErrorResult = { cause?: string; fix?: string; patch?: string | null };

type PlanApproach = {
  name?: string;
  bestFor?: string;
  steps?: string[];
  tradeoffs?: string;
};

type PlanResult = {
  summary?: string;
  approaches?: PlanApproach[];
  videoQueries?: string[];
  docTopics?: { title?: string; query?: string }[];
};

type Tab = "generate" | "plan" | "explain";

// Build guaranteed-working reference links from the model's search phrases
// (we never let the model emit raw URLs — those would be hallucinated).
const ytSearch = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`n8n ${q}`)}`;
const docSearch = (q: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(`site:docs.n8n.io ${q}`)}`;

export default function AIAssistantPage() {
  const [tab, setTab] = useState<Tab>("generate");

  const [prompt, setPrompt] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState("");
  const [result, setResult] = useState<WorkflowResult | null>(null);

  const [errorLog, setErrorLog] = useState("");
  const [expLoading, setExpLoading] = useState(false);
  const [expError, setExpError] = useState("");
  const [explanation, setExplanation] = useState<ErrorResult | null>(null);

  const [idea, setIdea] = useState("");
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");
  const [plan, setPlan] = useState<PlanResult | null>(null);

  async function makePlan() {
    if (!idea.trim() || planLoading) return;
    setPlanLoading(true);
    setPlanError("");
    setPlan(null);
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

  async function generate() {
    if (!prompt.trim() || genLoading) return;
    setGenLoading(true);
    setGenError("");
    setResult(null);
    try {
      const res = await fetch("/api/generate-workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const json = await res.json();
      if (!res.ok) setGenError(json.error ?? "Generation failed.");
      else setResult(json);
    } catch {
      setGenError("Network error. Try again.");
    } finally {
      setGenLoading(false);
    }
  }

  async function explain() {
    if (!errorLog.trim() || expLoading) return;
    setExpLoading(true);
    setExpError("");
    setExplanation(null);
    try {
      const res = await fetch("/api/explain-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ errorLog }),
      });
      const json = await res.json();
      if (!res.ok) setExpError(json.error ?? "Explanation failed.");
      else setExplanation(json);
    } catch {
      setExpError("Network error. Try again.");
    } finally {
      setExpLoading(false);
    }
  }

  const workflowJson = result?.workflow
    ? JSON.stringify(result.workflow, null, 2)
    : "";

  function copyWorkflow() {
    if (workflowJson) navigator.clipboard.writeText(workflowJson);
  }

  function downloadWorkflow() {
    if (!workflowJson) return;
    const url = URL.createObjectURL(
      new Blob([workflowJson], { type: "application/json" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${result?.name ?? "workflow"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-accent" />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
          AI Assistant
        </h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground font-body">
        Describe an automation in plain English, or paste a failed run to get a
        fix.
      </p>

      <div className="mt-6 flex w-fit rounded-lg border border-border bg-card p-0.5">
        <button
          onClick={() => setTab("generate")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors font-body ${
            tab === "generate"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Wand2 className="h-4 w-4" />
          Generate workflow
        </button>
        <button
          onClick={() => setTab("plan")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors font-body ${
            tab === "plan"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Route className="h-4 w-4" />
          Plan it
        </button>
        <button
          onClick={() => setTab("explain")}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors font-body ${
            tab === "explain"
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bug className="h-4 w-4" />
          Explain an error
        </button>
      </div>

      {tab === "generate" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. When I get a new email in Gmail with an attachment, save the attachment to Google Drive and post a message to the #ops Slack channel."
              rows={8}
              className="w-full resize-none rounded-xl border border-border bg-card p-4 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
            />
            <button
              onClick={generate}
              disabled={genLoading}
              className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
            >
              {genLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {genLoading ? "Generating…" : "Generate workflow"}
            </button>
            {genError && (
              <p className="text-sm text-red-500 font-body">{genError}</p>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {!result && !genLoading && (
              <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground font-body">
                Your generated workflow will appear here.
              </div>
            )}

            {result && (
              <>
                {result.summary && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h2 className="text-sm font-semibold text-foreground font-body">
                      {result.name ?? "Workflow"}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground font-body">
                      {result.summary}
                    </p>
                  </div>
                )}

                {result.services && result.services.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      Services to connect
                    </h3>
                    <div className="mt-3 flex flex-col gap-2">
                      {result.services.map((s) => (
                        <div
                          key={s.name}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2"
                        >
                          <div>
                            <p className="text-sm font-medium text-foreground font-body">
                              {s.name}
                            </p>
                            <p className="text-xs text-muted-foreground font-body">
                              {s.reason}
                            </p>
                          </div>
                          <Link
                            href="/dashboard/connections"
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted font-body"
                          >
                            <Plug className="h-3.5 w-3.5" />
                            Connect
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.steps && result.steps.length > 0 && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      Steps
                    </h3>
                    <ol className="mt-3 flex flex-col gap-3">
                      {result.steps.map((s, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted text-[0.7rem] font-medium text-foreground font-body">
                            {i + 1}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-foreground font-body">
                              {s.title}
                            </p>
                            <p className="text-xs text-muted-foreground font-body">
                              {s.detail}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {workflowJson && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                        n8n workflow
                      </h3>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={copyWorkflow}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground font-body"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </button>
                        <button
                          onClick={downloadWorkflow}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground font-body"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      </div>
                    </div>
                    <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-200 font-mono">
                      {workflowJson}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : tab === "plan" ? (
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
            {planError && (
              <p className="text-sm text-red-500 font-body">{planError}</p>
            )}
          </div>

          {!plan && !planLoading && (
            <div className="grid place-items-center rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground font-body">
              Build steps, different approaches, and videos & docs to learn
              from will appear here.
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

              {/* Two parts: build approaches (left) | resources (right) */}
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Left: approaches */}
                <div className="flex flex-col gap-3">
                  {plan.approaches && plan.approaches.length > 0 && (
                    <>
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                        Approaches
                      </h3>
                      {plan.approaches.map((a, i) => (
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
                        </div>
                      ))}
                    </>
                  )}
                </div>

                {/* Right: resources (videos & docs) */}
                <div className="flex flex-col gap-4">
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
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <textarea
              value={errorLog}
              onChange={(e) => setErrorLog(e.target.value)}
              placeholder="Paste the failed execution log or error message here…"
              rows={8}
              className="w-full resize-none rounded-xl border border-border bg-card p-4 font-mono text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring"
            />
            <button
              onClick={explain}
              disabled={expLoading}
              className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 font-body"
            >
              {expLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Bug className="h-4 w-4" />
              )}
              {expLoading ? "Analyzing…" : "Explain the error"}
            </button>
            {expError && (
              <p className="text-sm text-red-500 font-body">{expError}</p>
            )}
          </div>

          <div className="flex flex-col gap-4">
            {!explanation && !expLoading && (
              <div className="grid flex-1 place-items-center rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground font-body">
                A plain-English diagnosis and fix will appear here.
              </div>
            )}
            {explanation && (
              <>
                {explanation.cause && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      What went wrong
                    </h3>
                    <p className="mt-2 text-sm text-foreground font-body">
                      {explanation.cause}
                    </p>
                  </div>
                )}
                {explanation.fix && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      How to fix it
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-foreground font-body">
                      {explanation.fix}
                    </p>
                  </div>
                )}
                {explanation.patch && (
                  <div className="rounded-xl border border-border bg-card p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      Suggested patch
                    </h3>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-200 font-mono">
                      {explanation.patch}
                    </pre>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
