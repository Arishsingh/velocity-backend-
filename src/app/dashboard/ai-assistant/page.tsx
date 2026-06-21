"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, Wand2, Bug, Plug, Copy, Download, Loader2 } from "lucide-react";

type WorkflowResult = {
  name?: string;
  summary?: string;
  services?: { name: string; reason: string }[];
  steps?: { title: string; detail: string }[];
  workflow?: unknown;
};

type ErrorResult = { cause?: string; fix?: string; patch?: string | null };

type Tab = "generate" | "explain";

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
