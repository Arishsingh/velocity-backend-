"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Loader2,
  Paperclip,
  Settings2,
  BarChart3,
  Mail,
  Table,
  Webhook,
  Clock,
  FileText,
  GitBranch,
  ArrowRight,
  Copy,
  Download,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Msg = { role: "user" | "assistant"; content: string; kind?: "file" };

type Segment =
  | { type: "text"; text: string }
  | { type: "code"; lang: string; code: string };

function splitContent(content: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```(\w*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content))) {
    if (m.index > last) {
      segments.push({ type: "text", text: content.slice(last, m.index) });
    }
    segments.push({ type: "code", lang: m[1] || "", code: m[2].trim() });
    last = regex.lastIndex;
  }
  if (last < content.length) {
    segments.push({ type: "text", text: content.slice(last) });
  }
  return segments;
}

function CodeBlock({
  lang,
  code,
  asFile = false,
}: {
  lang: string;
  code: string;
  asFile?: boolean;
}) {
  const isJson = lang === "json" || /^\s*[[{]/.test(code);
  function copy() {
    navigator.clipboard.writeText(code);
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([code], { type: isJson ? "application/json" : "text/plain" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = isJson ? "workflow.json" : "snippet.txt";
    a.click();
    URL.revokeObjectURL(url);
  }
  if (isJson && asFile) {
    return (
      <div className="my-3 flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted">
            <FileText className="h-4 w-4 text-foreground" />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-medium text-foreground font-body">
              workflow.json
            </span>
            <span className="text-xs text-muted-foreground font-body">
              n8n workflow · import into n8n
            </span>
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <button
            onClick={copy}
            className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Copy JSON"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-border">
      <div className="flex items-center justify-between bg-muted px-3 py-1.5">
        <span className="text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground font-body">
          {lang || "code"}
        </span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-background hover:text-foreground font-body"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy
        </button>
      </div>
      <pre className="max-h-80 overflow-auto bg-neutral-950 p-3 text-xs leading-relaxed text-neutral-200 font-mono">
        {code}
      </pre>
    </div>
  );
}

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[\s\S]+?\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? (
          <strong key={i} className="font-semibold text-foreground">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

function MessageContent({
  content,
  fileMode = false,
}: {
  content: string;
  fileMode?: boolean;
}) {
  return (
    <>
      {splitContent(content).map((seg, i) =>
        seg.type === "code" ? (
          <CodeBlock key={i} lang={seg.lang} code={seg.code} asFile={fileMode} />
        ) : (
          <span key={i} className="whitespace-pre-wrap">
            <RichText text={seg.text} />
          </span>
        )
      )}
    </>
  );
}

const CHIPS: { icon: LucideIcon; label: string; prompt: string }[] = [
  {
    icon: Mail,
    label: "Email → Slack",
    prompt: "When I get a new Gmail email with an attachment, post it to Slack.",
  },
  {
    icon: Table,
    label: "Sheets Sync",
    prompt: "Sync new Typeform responses into a Google Sheet row.",
  },
  {
    icon: Webhook,
    label: "Webhook",
    prompt: "Receive a webhook and forward the payload to a Discord channel.",
  },
  {
    icon: Clock,
    label: "Daily Digest",
    prompt: "Every morning, summarize yesterday's new emails into one digest.",
  },
  {
    icon: FileText,
    label: "Sign-up Form",
    prompt: "When someone submits a sign-up form, add them to my CRM and email them.",
  },
];

export default function WorkflowsChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, loading]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || loading) return;

    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
      } else {
        const reply: string = json.reply ?? "";
        const segs = splitContent(reply);
        const firstCode = segs.findIndex((s) => s.type === "code");

        if (firstCode !== -1) {
          const fileSeg = segs[firstCode];
          const fileMsg =
            fileSeg.type === "code"
              ? "```" + fileSeg.lang + "\n" + fileSeg.code + "\n```"
              : "";

          if (fileSeg.type === "code") {
            try {
              localStorage.setItem("velocity_last_workflow", fileSeg.code);
            } catch {
              // ignore storage errors
            }
          }

          const restMsg = segs
            .filter((_, idx) => idx !== firstCode)
            .map((s) =>
              s.type === "code" ? "```" + s.lang + "\n" + s.code + "\n```" : s.text
            )
            .join("")
            .trim();

          setMessages((m) => [
            ...m,
            { role: "assistant", content: fileMsg, kind: "file" },
            ...(restMsg ? [{ role: "assistant" as const, content: restMsg }] : []),
          ]);
        } else {
          setMessages((m) => [...m, { role: "assistant", content: reply }]);
        }
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const Composer = (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-[0_8px_30px_-14px_rgba(0,0,0,0.15)]">
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send(input);
          }
        }}
        rows={messages.length > 0 ? 2 : 5}
        placeholder="Describe the automation you want to build..."
        className="w-full resize-none bg-transparent px-1 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground font-body"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground font-body">
          <BarChart3 className="h-3.5 w-3.5" />
          velocity-1.0
        </span>
        <div className="flex items-center gap-1">
          <button className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <Settings2 className="h-4 w-4" />
          </button>
          <button className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <Paperclip className="h-4 w-4" />
          </button>
          <button
            onClick={() => send(input)}
            disabled={loading || !input.trim()}
            className="grid h-8 w-8 place-items-center rounded-lg bg-foreground text-background transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  // Chat view (after the first message)
  if (messages.length > 0) {
    return (
      <div className="flex h-full flex-col">
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 md:px-8">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed font-body ${
                    m.role === "user"
                      ? "max-w-[85%] whitespace-pre-wrap bg-primary text-primary-foreground"
                      : "w-full border border-border bg-card text-foreground"
                  }`}
                >
                  {m.role === "user" ? (
                    m.content
                  ) : (
                    <MessageContent
                      content={m.content}
                      fileMode={m.kind === "file"}
                    />
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground font-body">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking…
                </div>
              </div>
            )}
            {error && (
              <p className="text-center text-sm text-red-500 font-body">{error}</p>
            )}
          </div>
        </div>
        <div className="border-t border-border px-6 py-4 md:px-8">
          <div className="mx-auto max-w-3xl">{Composer}</div>
        </div>
      </div>
    );
  }

  // Welcome / hero view (v0 style)
  return (
    <div className="flex h-full items-center justify-center overflow-y-auto px-6 py-10">
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2 py-1 text-xs text-muted-foreground font-body">
            <span className="rounded-full bg-foreground px-2 py-0.5 text-[0.65rem] font-semibold text-background">
              New
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5" />
              Sync your workflows with GitHub
            </span>
            <span className="inline-flex items-center gap-0.5 text-foreground">
              Try it now
              <ArrowRight className="h-3 w-3" />
            </span>
          </span>
        </div>

        <h1 className="mt-8 text-center text-3xl md:text-4xl font-semibold tracking-tight text-foreground font-body">
          What can I help you automate?
        </h1>

        <div className="mt-8">{Composer}</div>

        {error && (
          <p className="mt-3 text-center text-sm text-red-500 font-body">{error}</p>
        )}

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {CHIPS.map(({ icon: Icon, label, prompt }) => (
            <button
              key={label}
              onClick={() => send(prompt)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
            >
              <Icon className="h-4 w-4 text-muted-foreground" />
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
