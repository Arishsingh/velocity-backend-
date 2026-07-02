// Module-level chat generation store.
//
// The workflow chat request used to run inside the Workflows page component, so
// navigating to another route unmounted it: the "Thinking…" indicator vanished
// and, if the reply landed after you left, nothing surfaced it on return. This
// store hoists the request out of React. The fetch runs here regardless of
// which component is mounted; it appends the assistant reply to the message
// cache when it resolves, and notifies subscribers so a mounted view can update
// live. Navigate away mid-generation and the reply is still captured; come back
// and it's there.

import { extractWorkflowJsonFromContent } from "@/lib/extractWorkflow";
import { getAnthropicKey } from "@/lib/aiKey";
import { getSupabase } from "@/lib/supabase";

export type Msg = { role: "user" | "assistant"; content: string; kind?: "file" };

const MSG_PREFIX = "velocity_msgs_";
const WORKFLOWS_UPDATED_EVENT = "velocity:workflows-updated";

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

async function authFetch(path: string, init?: RequestInit): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers(init?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init?.body) headers.set("Content-Type", "application/json");
  // BYOK: route AI calls through the user's own Anthropic key when they set one.
  const anthropicKey = getAnthropicKey();
  if (anthropicKey) headers.set("x-anthropic-key", anthropicKey);
  return fetch(path, { ...init, headers });
}

// Conversations with an in-flight reply.
const generating = new Set<string>();
// Bumped on every change so useSyncExternalStore re-reads.
let version = 0;
const listeners = new Set<() => void>();

// Result delivery to whichever view is mounted. The store still writes the
// reply to the cache, so consumers that were unmounted at completion pick it up
// on their next load — these callbacks are just for a live, mounted update.
export type ChatResult =
  | { convId: string; ok: true; reply: string }
  | { convId: string; ok: false; error: string };
const resultListeners = new Set<(result: ChatResult) => void>();

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

export function subscribeGeneration(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getGenerationVersion(): number {
  return version;
}

export function getGenerationServerVersion(): number {
  return 0;
}

export function isGenerating(convId: string | null): boolean {
  return convId !== null && generating.has(convId);
}

// Register a listener for completed replies/errors. Returns an unsubscribe fn.
export function onChatResult(listener: (result: ChatResult) => void) {
  resultListeners.add(listener);
  return () => {
    resultListeners.delete(listener);
  };
}

function deliver(result: ChatResult) {
  for (const listener of resultListeners) listener(result);
}

// Kick off a reply for an existing conversation. Safe to call and forget: the
// request completes independently of the caller's lifecycle.
export function sendChat(convId: string, content: string) {
  if (generating.has(convId)) return;
  generating.add(convId);
  emit();

  void (async () => {
    try {
      const res = await authFetch("/api/chat", {
        method: "POST",
        body: JSON.stringify({ conversationId: convId, content }),
      });
      const json = await res.json();

      if (!res.ok) {
        deliver({ convId, ok: false, error: json.error ?? "Something went wrong." });
        return;
      }

      const reply: string = json.reply ?? "";

      // Persist the assistant turn to the message cache so it's present when the
      // conversation is reopened, even if no view was mounted at completion.
      const cached = loadMsgCache(convId) ?? [];
      saveMsgCache(convId, [...cached, { role: "assistant", content: reply }]);

      const workflowJson = extractWorkflowJsonFromContent(reply);
      if (workflowJson && typeof window !== "undefined") {
        window.dispatchEvent(new Event(WORKFLOWS_UPDATED_EVENT));
      }

      deliver({ convId, ok: true, reply });
    } catch {
      deliver({ convId, ok: false, error: "Network error. Try again." });
    } finally {
      generating.delete(convId);
      emit();
    }
  })();
}
