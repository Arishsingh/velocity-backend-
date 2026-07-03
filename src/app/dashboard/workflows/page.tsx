"use client";

import { memo, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Loader2,
  Settings2,
  Mail,
  Table,
  Webhook,
  Clock,
  FileText,
  GitBranch,
  ArrowRight,
  Copy,
  Check,
  Download,
  ArrowUpRight,
  Plus,
  Trash2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { getSupabase } from "@/lib/supabase";
import {
  getGenerationServerVersion,
  getGenerationVersion,
  isGenerating,
  onChatResult,
  sendChat,
  subscribeGeneration,
} from "@/lib/chatGenerationStore";

type Msg = { role: "user" | "assistant"; content: string; kind?: "file" };

type ConversationMeta = { id: string; title: string; updated_at: string };

// Remembers the last-open conversation so it survives a reload / hot reload.
// A special sentinel marks "the user was composing a brand-new chat".
const ACTIVE_KEY = "velocity_active_conversation";
const NEW_CHAT = "__new__";
const HANDOFF_CHAT_KEY = "velocity_workflows_handoff_chat";
const WORKFLOWS_UPDATED_EVENT = "velocity:workflows-updated";

function notifyWorkflowsUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WORKFLOWS_UPDATED_EVENT));
}

function readSessionFirst(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    const sessionValue = window.sessionStorage.getItem(key);
    if (sessionValue !== null) return sessionValue;

    const localValue = window.localStorage.getItem(key);
    if (localValue !== null) {
      window.sessionStorage.setItem(key, localValue);
      window.localStorage.removeItem(key);
      return localValue;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeSessionOnly(key: string, value: string | null) {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function rememberActive(id: string | null) {
  writeSessionOnly(ACTIVE_KEY, id);
}

function rememberNewChat() {
  writeSessionOnly(ACTIVE_KEY, NEW_CHAT);
}

function readRememberedActive(): string | null {
  return readSessionFirst(ACTIVE_KEY);
}

function rememberHandoffChat(id: string | null) {
  writeSessionOnly(HANDOFF_CHAT_KEY, id);
}

function readHandoffChat(): string | null {
  return readSessionFirst(HANDOFF_CHAT_KEY);
}

// Per-conversation composer drafts, so unsent text survives leaving the page.
const DRAFT_PREFIX = "velocity_draft_";
const COMPOSER_STATE_KEY = "velocity_workflows_composer_state";

type ComposerState = { activeId: string | null; input: string };

function loadDraft(id: string | null): string {
  return readSessionFirst(DRAFT_PREFIX + (id ?? "new")) ?? "";
}
function saveDraft(id: string | null, text: string) {
  writeSessionOnly(DRAFT_PREFIX + (id ?? "new"), text || null);
}

function loadComposerState(): ComposerState | null {
  try {
    const raw = readSessionFirst(COMPOSER_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ComposerState;
    if (
      !parsed ||
      (parsed.activeId !== null && typeof parsed.activeId !== "string") ||
      typeof parsed.input !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveComposerState(state: ComposerState | null) {
  try {
    if (!state || (!state.input && state.activeId === null)) {
      writeSessionOnly(COMPOSER_STATE_KEY, null);
      return;
    }
    writeSessionOnly(COMPOSER_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function consumePrefillPrompt(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const sessionValue = window.sessionStorage.getItem("velocity_prefill_prompt");
    const localValue = window.localStorage.getItem("velocity_prefill_prompt");
    window.sessionStorage.removeItem("velocity_prefill_prompt");
    window.localStorage.removeItem("velocity_prefill_prompt");
    return sessionValue ?? localValue;
  } catch {
    return null;
  }
}

// Cache a conversation's messages so they show instantly on return, even
// before (or if) the server refetch completes.
const MSG_PREFIX = "velocity_msgs_";
function loadMsgCache(id: string): Msg[] | null {
  try {
    const raw = localStorage.getItem(MSG_PREFIX + id);
    return raw ? (JSON.parse(raw) as Msg[]) : null;
  } catch {
    return null;
  }
}
function saveMsgCache(id: string, msgs: Msg[]) {
  try {
    localStorage.setItem(MSG_PREFIX + id, JSON.stringify(msgs));
  } catch {
    // ignore storage errors (quota, etc.)
  }
}

// Attaches the Supabase access token so the API routes can identify the user.
// getSession() can throw "Failed to fetch" if a background token refresh races a
// network blip — don't let that abort the whole request (it would surface as a
// misleading "network error"); fall back to sending without a token so the route
// returns a clear 401 instead.
async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  let token: string | undefined;
  if (supabase) {
    try {
      token = (await supabase.auth.getSession()).data.session?.access_token;
    } catch {
      token = undefined;
    }
  }
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  return fetch(path, { ...init, headers });
}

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
    const tail = content.slice(last);
    // An unterminated fence (model ran out of tokens or forgot to close it)
    // would otherwise render the workflow JSON as plain text. Treat everything
    // after the dangling ``` as code so the file card still appears.
    const open = /```(\w*)\n?([\s\S]*)$/.exec(tail);
    if (open) {
      if (open.index > 0) {
        segments.push({ type: "text", text: tail.slice(0, open.index) });
      }
      const code = open[2].trim();
      if (code) segments.push({ type: "code", lang: open[1] || "", code });
    } else {
      segments.push({ type: "text", text: tail });
    }
  }
  return segments;
}

// Clipboard access can throw (insecure context, permissions) — never let a
// copy button take the page down. Returns whether the copy succeeded.
async function safeCopy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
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
  const router = useRouter();
  const isJson = lang === "json" || /^\s*[[{]/.test(code);
  function copy() {
    void safeCopy(code);
  }
  // Open this workflow in the editor (canvas) in the same tab via a one-shot key.
  function openInEditor() {
    try {
      localStorage.setItem("velocity_editor_workflow", code);
    } catch {
      // ignore storage errors
    }
    router.push("/dashboard/executions");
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
  // Any n8n workflow JSON renders as a downloadable file card — whether it came
  // from a live reply or was reloaded from a saved conversation.
  if (isJson) {
    void asFile;
    return (
      <div className="my-3 rounded-xl border border-border bg-card p-3">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={openInEditor}
            title="Open in the workflow editor"
            className="group flex flex-1 items-center gap-2.5 text-left"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-muted">
              <FileText className="h-4 w-4 text-foreground" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-foreground transition-colors group-hover:text-primary font-body">
                workflow.json
              </span>
              <span className="text-xs text-muted-foreground font-body">
                n8n workflow · click to open in editor
              </span>
            </span>
          </button>
          <span className="flex shrink-0 items-center gap-1.5">
            <button
              onClick={copy}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Copy JSON"
            >
              <Copy className="h-4 w-4" />
            </button>
            <button
              onClick={download}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Download workflow.json"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              onClick={openInEditor}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              Open
            </button>
          </span>
        </div>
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

// Inline markdown: **bold** and `code`.
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[\s\S]+?\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("**") && p.endsWith("**")) {
          return (
            <strong key={i} className="font-semibold text-foreground">
              {p.slice(2, -2)}
            </strong>
          );
        }
        if (p.length > 1 && p.startsWith("`") && p.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded bg-muted px-1 py-0.5 text-[0.85em] text-foreground font-mono"
            >
              {p.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

// Block-level markdown for assistant prose: headings, bullet / numbered lists,
// and paragraphs. (Code fences are handled separately by splitContent.)
function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\n{3,}/g, "\n\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  const isBullet = (l: string) => /^\s*[-*]\s+/.test(l);
  const isOrdered = (l: string) => /^\s*\d+\.\s+/.test(l);
  const isHeading = (l: string) => /^\s*#{1,6}\s+/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }

    const heading = /^\s*(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const small = heading[1].length >= 3;
      blocks.push(
        <p
          key={key++}
          className={`mt-3 mb-1 font-semibold text-foreground font-body ${
            small ? "text-sm" : "text-base"
          }`}
        >
          <RichText text={heading[2]} />
        </p>,
      );
      i++;
      continue;
    }

    if (isBullet(line)) {
      const items: string[] = [];
      while (i < lines.length && isBullet(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={key++} className="my-1.5 list-disc space-y-1 pl-5">
          {items.map((it, idx) => (
            <li key={idx} className="text-sm leading-relaxed">
              <RichText text={it} />
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (isOrdered(line)) {
      const items: string[] = [];
      while (i < lines.length && isOrdered(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={key++} className="my-1.5 list-decimal space-y-1 pl-5">
          {items.map((it, idx) => (
            <li key={idx} className="text-sm leading-relaxed">
              <RichText text={it} />
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !isHeading(lines[i]) &&
      !isBullet(lines[i]) &&
      !isOrdered(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={key++} className="my-1.5 text-sm leading-relaxed">
        <RichText text={para.join(" ")} />
      </p>,
    );
  }

  return <>{blocks}</>;
}

function CopyButton({ text, className }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (!(await safeCopy(text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button
      onClick={copy}
      title="Copy prompt"
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground font-body ${className ?? ""}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Copy className="h-3.5 w-3.5" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// Memoized: message content is immutable once rendered, so keystrokes in the
// composer (which re-render the whole page) must not re-parse every message.
const MessageContent = memo(function MessageContent({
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
          <Markdown key={i} text={seg.text} />
        )
      )}
    </>
  );
});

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

// Attaching arbitrary huge/binary files would freeze the composer; cap size.
const MAX_ATTACH_BYTES = 1_000_000;

export default function WorkflowsChat() {
  const router = useRouter();
  const bootstrappedRef = useRef(false);
  // Re-entry guard: prevents a double Enter / double chip click on a brand-new
  // chat from creating two conversations while the first POST is in flight.
  const creatingRef = useRef(false);
  const [creating, setCreating] = useState(false);
  const [conversations, setConversations] = useState<ConversationMeta[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileChatsOpen, setMobileChatsOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  // Generation state lives in a module-level store, so a reply keeps generating
  // (and surfaces on return) even after this page unmounts. Per-conversation, so
  // you can switch chats while one is still "Thinking…". The version subscription
  // just triggers re-renders; isGenerating() reads the live set.
  const generationVersion = useSyncExternalStore(
    subscribeGeneration,
    getGenerationVersion,
    getGenerationServerVersion,
  );
  const [loadingHistory, setLoadingHistory] = useState(false);
  // Latest active conversation id, for routing an async reply to the right chat.
  const activeIdRef = useRef<string | null>(null);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const attachRef = useRef<HTMLInputElement>(null);

  function resetComposerHeight() {
    if (taRef.current) taRef.current.style.height = "auto";
  }

  // Attach a file by appending its text into the composer (e.g. an existing
  // workflow JSON or notes to build from).
  function onAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_ATTACH_BYTES) {
      setError("That file is too large to attach (max 1 MB of text).");
      return;
    }
    file
      .text()
      .then((text) => {
        // A binary file read as text is useless noise for the model.
        if (text.includes("\u0000")) {
          setError("That file doesn't look like text — attach JSON, TXT, or MD.");
          return;
        }
        setError("");
        setInput((prev) => (prev ? `${prev}\n\n${text}` : text));
      })
      .catch(() => setError("Could not read that file. Try again."));
  }

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Cache the current chat's messages so they survive navigation.
  useEffect(() => {
    if (activeId && messages.length > 0) saveMsgCache(activeId, messages);
  }, [activeId, messages]);

  useEffect(() => {
    saveDraft(activeId, input);
    saveComposerState({ activeId, input });
  }, [activeId, input]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, generationVersion]);

  // Load the conversation list on mount, then re-open the last-active chat so
  // it survives a reload / hot reload.
  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    (async () => {
      const prefill = consumePrefillPrompt();
      const composerState = loadComposerState();
      const handoffChatId = readHandoffChat();

      if (prefill) {
        setSidebarOpen(true);
        setError("");
        setInput(prefill);
        if (handoffChatId) {
          const cached = loadMsgCache(handoffChatId);
          setActiveId(handoffChatId);
          rememberActive(handoffChatId);
          setMessages(cached ?? []);
          setLoadingHistory(!cached);
          saveDraft(handoffChatId, prefill);
          saveComposerState({ activeId: handoffChatId, input: prefill });
        } else {
          setActiveId(null);
          setMessages([]);
          saveDraft(null, prefill);
          saveComposerState({ activeId: null, input: prefill });
          rememberNewChat();
        }
      } else if (composerState?.input) {
        setMessages([]);
        setError("");
        setInput(composerState.input);
        if (composerState.activeId) {
          setActiveId(composerState.activeId);
          rememberActive(composerState.activeId);
          saveDraft(composerState.activeId, composerState.input);
        } else {
          setActiveId(null);
          saveDraft(null, composerState.input);
          rememberNewChat();
        }
      }

      try {
        const res = await authFetch("/api/conversations");
        const json = await res.json();
        if (!res.ok) return;
        const list: ConversationMeta[] = json.conversations ?? [];
        setConversations(list);

        // If the Workflow Planner handed us a build prompt, create a brand-new
        // chat (so it shows up in the sidebar) and open it with the prompt
        // pre-filled in the composer — no model call, the user reviews + sends.
        if (prefill) {
          if (handoffChatId && list.some((c) => c.id === handoffChatId)) {
            const cached = loadMsgCache(handoffChatId);
            if (cached) setMessages(cached);
            setActiveId(handoffChatId);
            rememberActive(handoffChatId);
            setLoadingHistory(!cached);
            try {
              const r = await authFetch(`/api/conversations/${handoffChatId}`);
              const j = await r.json();
              if (r.ok) {
                reconcileServerMessages(
                  handoffChatId,
                  (j.messages ?? []).map((m: { role: Msg["role"]; content: string }) => ({
                    role: m.role,
                    content: m.content,
                  })),
                );
              }
            } finally {
              if (activeIdRef.current === handoffChatId) setLoadingHistory(false);
            }
            return;
          }

          try {
            const cres = await authFetch("/api/conversations", {
              method: "POST",
              body: JSON.stringify({ title: prefill.slice(0, 60) }),
            });
            const cjson = await cres.json();
            if (cres.ok && cjson.conversation) {
              setConversations((cur) => [cjson.conversation, ...cur]);
              setActiveId(cjson.conversation.id);
              rememberActive(cjson.conversation.id);
              saveDraft(cjson.conversation.id, prefill);
              saveDraft(null, "");
              rememberHandoffChat(cjson.conversation.id);
              saveComposerState({
                activeId: cjson.conversation.id,
                input: prefill,
              });
            } else {
              setActiveId(null);
              rememberNewChat();
              rememberHandoffChat(null);
              saveDraft(null, prefill);
            }
          } catch {
            setActiveId(null);
            rememberNewChat();
            rememberHandoffChat(null);
            saveDraft(null, prefill);
          }
          return;
        }

        const saved = readRememberedActive();

        if (composerState?.input && composerState.activeId === null) {
          setActiveId(null);
          setMessages([]);
          setInput(composerState.input);
          return;
        }

        if (
          composerState?.input &&
          composerState.activeId &&
          !list.some((c) => c.id === composerState.activeId)
        ) {
          setActiveId(null);
          setMessages([]);
          setInput(composerState.input);
          saveDraft(null, composerState.input);
          rememberNewChat();
          return;
        }

        // The user was on a brand-new (unsent) chat — restore that view and its
        // draft instead of jumping into an old conversation.
        if (saved === NEW_CHAT) {
          setActiveId(null);
          setMessages([]);
          setInput(
            composerState?.activeId === null
              ? composerState.input
              : loadDraft(null),
          );
          return;
        }

        // Re-open the remembered chat, or fall back to the most recent one
        // (the list is ordered newest-first), so a chat is always restored.
        const target =
          composerState?.activeId &&
          list.some((c) => c.id === composerState.activeId)
            ? composerState.activeId
            : saved && list.some((c) => c.id === saved)
              ? saved
              : list[0]?.id ?? null;

        if (target) {
          // Show cached messages instantly so nothing looks "lost" on return.
          const cached = loadMsgCache(target);
          if (cached) setMessages(cached);
          setActiveId(target);
          rememberActive(target);
          const restoredInput =
            composerState?.activeId === target
              ? composerState.input
              : loadDraft(target);
          setInput(restoredInput);
          if (restoredInput) saveDraft(target, restoredInput);
          setLoadingHistory(!cached);
          try {
            const r = await authFetch(`/api/conversations/${target}`);
            const j = await r.json();
            if (r.ok) {
              reconcileServerMessages(
                target,
                (j.messages ?? []).map((m: { role: Msg["role"]; content: string }) => ({
                  role: m.role,
                  content: m.content,
                })),
              );
            }
          } finally {
            // Always clear the spinner, even if the restore request throws
            // (e.g. a stale session token) — otherwise the chat is stuck on
            // "Loading…" and never opens.
            if (activeIdRef.current === target) setLoadingHistory(false);
          }
        }
      } catch {
        setLoadingHistory(false);
        // sidebar stays empty; chat still works
      }
    })();
  }, []);

  // Apply a server message refetch without clobbering the live view. Two races
  // this guards, both triggered by switching between chats that are generating:
  //  1. Wrong-chat clobber — the fetch resolves after the user switched away;
  //     without the guard it would splat one chat's messages into another.
  //  2. Reply shrink-clobber — a generation's reply was appended while the fetch
  //     was in flight, so the (older) server snapshot lacks it; replacing would
  //     make the just-arrived workflow flicker away. Never shrink below what's
  //     shown; once the server catches up (equal length) it becomes canonical.
  function reconcileServerMessages(id: string, serverMsgs: Msg[]) {
    if (activeIdRef.current !== id) return;
    setMessages((current) => (serverMsgs.length < current.length ? current : serverMsgs));
  }

  // Move a conversation to the top of the list after a new message.
  function bumpConversation(id: string) {
    setConversations((list) => {
      const found = list.find((c) => c.id === id);
      if (!found) return list;
      const rest = list.filter((c) => c.id !== id);
      return [{ ...found, updated_at: new Date().toISOString() }, ...rest];
    });
  }

  // A generation that finishes (in this or any other mounted state) delivers its
  // reply here. Update the visible chat only if we're still viewing that
  // conversation; otherwise the store has already cached it for when we return.
  useEffect(() => {
    return onChatResult((result) => {
      if (result.ok) bumpConversation(result.convId);
      if (activeIdRef.current !== result.convId) return;
      if (result.ok) {
        setMessages((m) => [...m, { role: "assistant", content: result.reply }]);
      } else {
        setError(result.error);
      }
    });
  }, []);

  function newChat() {
    setActiveId(null);
    rememberNewChat();
    rememberHandoffChat(null);
    setMessages([]);
    setError("");
    setInput("");
    saveDraft(null, "");
    saveComposerState(null);
    setMobileChatsOpen(false);
  }

  async function selectConversation(id: string) {
    setMobileChatsOpen(false);
    if (id === activeId) return;
    setActiveId(id);
    rememberActive(id);
    setInput(loadDraft(id));
    setError("");
    // Show cached messages immediately, then reconcile with the server.
    const cached = loadMsgCache(id);
    if (cached) setMessages(cached);
    else setMessages([]);
    setLoadingHistory(!cached);
    try {
      const res = await authFetch(`/api/conversations/${id}`);
      const json = await res.json();
      if (res.ok) {
        reconcileServerMessages(
          id,
          (json.messages ?? []).map((m: { role: Msg["role"]; content: string }) => ({
            role: m.role,
            content: m.content,
          })),
        );
      } else if (!cached && activeIdRef.current === id) {
        setError(json.error ?? "Could not load this chat.");
        setMessages([]);
      }
    } catch {
      if (!cached && activeIdRef.current === id) setError("Network error. Try again.");
    } finally {
      // Only clear the spinner if we're still on this chat; another chat we
      // switched to owns the flag now.
      if (activeIdRef.current === id) setLoadingHistory(false);
    }
  }

  async function deleteConversation(id: string, e: React.SyntheticEvent) {
    e.stopPropagation();
    const handoffChatId = readHandoffChat();
    try {
      await authFetch(`/api/conversations/${id}`, { method: "DELETE" });
    } catch {
      // optimistic removal below regardless
    }
    setConversations((list) => list.filter((c) => c.id !== id));
    // Purge everything cached for this chat so it can't resurface.
    try {
      localStorage.removeItem(MSG_PREFIX + id);
    } catch {
      // ignore storage errors
    }
    saveDraft(id, "");
    if (id === handoffChatId) rememberHandoffChat(null);
    if (id === activeId) newChat();
    notifyWorkflowsUpdated();
  }

  async function send(text: string) {
    const content = text.trim();
    // Block a double-send within the SAME active chat (other chats stay
    // usable), and re-entry while a new conversation is still being created —
    // otherwise a fast double Enter creates two conversations.
    if (!content || isGenerating(activeId) || creatingRef.current) return;

    // Create a conversation on the first message of a new chat.
    let convId = activeId;
    if (!convId) {
      creatingRef.current = true;
      setCreating(true);
      try {
        const res = await authFetch("/api/conversations", {
          method: "POST",
          body: JSON.stringify({ title: content.slice(0, 60) }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Could not start a chat.");
          return;
        }
        convId = json.conversation.id as string;
        setActiveId(convId);
        rememberActive(convId);
        setConversations((list) => [json.conversation, ...list]);
      } catch {
        setError("Network error. Try again.");
        return;
      } finally {
        creatingRef.current = false;
        setCreating(false);
      }
    }

    setMessages((m) => [...m, { role: "user", content }]);
    setInput("");
    resetComposerHeight();
    setError("");

    // Fire-and-forget: the store owns the request so it survives navigating away.
    // The reply arrives via the onChatResult subscription above.
    sendChat(convId, content);
  }

  // Is the currently-viewed chat generating? (read from the store; the
  // generationVersion subscription keeps this fresh)
  void generationVersion;
  const activeLoading = isGenerating(activeId);
  const hasComposerDraft = input.trim().length > 0;
  const showDraftPreview =
    messages.length === 0 && hasComposerDraft && activeId !== null && !activeLoading;
  // An open conversation with nothing to show yet — render a friendly hint
  // instead of a blank void with the composer stranded at the bottom.
  const showEmptyChat =
    messages.length === 0 && !activeLoading && !showDraftPreview && !error;

  const Composer = (
    <div className="flex items-end gap-1 rounded-3xl border border-border bg-card px-2 py-1.5 shadow-[0_8px_30px_-14px_rgba(0,0,0,0.15)]">
      <button
        type="button"
        title="Attach a file"
        onClick={() => attachRef.current?.click()}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Plus className="h-5 w-5" />
      </button>
      <input
        ref={attachRef}
        type="file"
        accept=".json,.txt,.md,application/json,text/plain"
        onChange={onAttachFile}
        className="hidden"
      />
      <textarea
        ref={taRef}
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          // Typing in the welcome view (no conversation yet) marks a new chat
          // so navigating away and back restores it instead of an old chat.
          // (Draft persistence happens in the [activeId, input] effect.)
          if (!activeId) {
            rememberNewChat();
          }
          e.target.style.height = "auto";
          e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
        }}
        onKeyDown={(e) => {
          // isComposing: don't send mid-IME-composition (Japanese/Chinese/…)
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send(input);
          }
        }}
        rows={1}
        placeholder="Describe the automation you want…"
        className="max-h-40 flex-1 resize-none self-center bg-transparent px-1 py-2 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground font-body"
      />
      <button
        type="button"
        title="Settings"
        onClick={() => router.push("/dashboard/settings")}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Settings2 className="h-[18px] w-[18px]" />
      </button>
      <button
        onClick={() => send(input)}
        disabled={activeLoading || creating || !input.trim()}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:opacity-40"
      >
        {activeLoading || creating ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ArrowUp className="h-4 w-4" />
        )}
      </button>
    </div>
  );

  const chatView = (
      <div className="flex h-full flex-col">
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 md:px-8">
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`group flex flex-col gap-1 ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed font-body ${
                    m.role === "user"
                      ? "max-w-[85%] whitespace-pre-wrap bg-primary text-primary-foreground dark:bg-secondary dark:text-foreground"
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
                {m.role === "user" && (
                  <CopyButton
                    text={m.content}
                    className="opacity-0 transition-opacity group-hover:opacity-100"
                  />
                )}
              </div>
            ))}
            {activeLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground font-body">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Thinking…
                </div>
              </div>
            )}
            {showDraftPreview && (
              <div className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl border border-dashed border-border bg-card px-4 py-3 text-sm leading-relaxed text-foreground/80 font-body">
                  {input}
                </div>
              </div>
            )}
            {error && (
              <p className="text-center text-sm text-red-500 font-body">{error}</p>
            )}
            {showEmptyChat && (
              <div className="grid min-h-[50vh] place-items-center text-center">
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <MessageSquare className="h-6 w-6 opacity-60" />
                  <p className="text-sm font-body">
                    Describe the automation you want to build to get started.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="px-6 py-4 md:px-8">
          <div className="mx-auto max-w-3xl">{Composer}</div>
        </div>
      </div>
  );

  const welcomeView = (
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

  const chatListBody = (
    <div className="flex-1 overflow-y-auto px-2 pb-3">
      {conversations.length === 0 ? (
        <p className="px-2 py-6 text-center text-xs text-muted-foreground font-body">
          No chats yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {conversations.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => selectConversation(c.id)}
                className={`group flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm transition-colors font-body ${
                  c.id === activeId
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">{c.title}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => deleteConversation(c.id, e)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      deleteConversation(c.id, e);
                    }
                  }}
                  className="opacity-0 transition-opacity hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100"
                  title="Delete chat"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const convSidebar = sidebarOpen ? (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card/40 md:flex">
      <div className="flex items-center justify-between gap-1 px-3 py-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
          Chats
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={newChat}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted font-body"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            title="Collapse chats"
            className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>
      {chatListBody}
    </aside>
  ) : null;

  // The desktop sidebar is md+ only; on phones the same list opens as a
  // drawer so chats are still reachable (switch, create, delete).
  const mobileDrawer = mobileChatsOpen ? (
    <div className="fixed inset-0 z-40 md:hidden">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => setMobileChatsOpen(false)}
        aria-hidden="true"
      />
      <aside className="absolute left-0 top-0 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-xl">
        <div className="flex items-center justify-between gap-1 px-3 py-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
            Chats
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={newChat}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted font-body"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
            <button
              onClick={() => setMobileChatsOpen(false)}
              title="Close chats"
              className="grid h-7 w-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        </div>
        {chatListBody}
      </aside>
    </div>
  ) : null;

  const mainView = loadingHistory ? (
    <div className="grid h-full place-items-center">
      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground font-body">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading…
      </span>
    </div>
  ) : activeId !== null || messages.length > 0 || activeLoading ? (
    chatView
  ) : (
    welcomeView
  );

  return (
    <div className="flex h-full">
      {convSidebar}
      {mobileDrawer}
      <div className="relative flex h-full min-w-0 flex-1 flex-col">
        {!sidebarOpen && (
          <button
            onClick={() => setSidebarOpen(true)}
            title="Show chats"
            className="absolute left-3 top-3 z-10 hidden h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:grid"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <button
          onClick={() => setMobileChatsOpen(true)}
          title="Show chats"
          className="absolute left-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        {mainView}
      </div>
    </div>
  );
}
