"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, MessageSquare } from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type Workflow = {
  id: string;
  conversationId: string;
  title: string;
  conversationTitle: string;
  created_at: string;
};

// Same key the workflows page reads on mount to re-open a specific chat.
const ACTIVE_KEY = "velocity_active_conversation";
const WORKFLOWS_UPDATED_EVENT = "velocity:workflows-updated";
// When the bell was last opened — workflows created after this are "unread".
const SEEN_KEY = "velocity_notifications_seen_at";

// Attaches the Supabase access token so workflow APIs can identify the user.
async function authFetch(path: string): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { headers });
}

// Returns the user's workflows, or null on failure (so callers can keep the
// current list rather than wiping it on a transient error).
async function fetchWorkflows(): Promise<Workflow[] | null> {
  try {
    const res = await authFetch("/api/workflows");
    const json = await res.json();
    if (res.ok) return json.workflows ?? [];
  } catch {
    // fall through
  }
  return null;
}

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

// "rail" = circular trigger in the left floating rail, panel opens to the right.
// "bar"  = top-nav trigger, panel opens below and aligned to the right edge.
type Variant = "rail" | "bar";

const TRIGGER: Record<Variant, string> = {
  rail: "h-10 w-10 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.94] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100",
  bar: "h-9 w-9 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.97] dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100",
};

const PANEL: Record<Variant, string> = {
  rail: "left-12 top-0",
  bar: "right-0 top-12",
};

export default function NotificationBell({ variant = "rail" }: { variant?: Variant }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  // Last time the bell was opened (persisted). Lazy-init from localStorage.
  const [seenAt, setSeenAt] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(SEEN_KEY);
    } catch {
      return null;
    }
  });
  const wrapRef = useRef<HTMLDivElement>(null);

  // Opening the bell marks everything currently there as read.
  function markSeen() {
    const now = new Date().toISOString();
    setSeenAt(now);
    try {
      localStorage.setItem(SEEN_KEY, now);
    } catch {
      // ignore storage errors
    }
  }

  // Refresh the workflow list (called from event handlers: opening the
  // dropdown and regaining window focus) so new workflows show up live.
  async function loadWorkflows() {
    const data = await fetchWorkflows();
    if (data) setWorkflows(data);
    setLoading(false);
  }

  // Initial load on mount (inline so setState happens after the await).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = await fetchWorkflows();
      if (cancelled) return;
      if (data) setWorkflows(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-fetch when the tab regains focus.
  useEffect(() => {
    function refreshWorkflows() {
      void loadWorkflows();
    }
    window.addEventListener("focus", refreshWorkflows);
    window.addEventListener(WORKFLOWS_UPDATED_EVENT, refreshWorkflows);
    return () => {
      window.removeEventListener("focus", refreshWorkflows);
      window.removeEventListener(WORKFLOWS_UPDATED_EVENT, refreshWorkflows);
    };
  }, []);

  // Close the dropdown on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Open a specific workflow in the workflows chat.
  function openWorkflow(conversationId: string) {
    try {
      sessionStorage.setItem(ACTIVE_KEY, conversationId);
      localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // ignore storage errors
    }
    setOpen(false);
    router.push("/dashboard/workflows");
  }

  const count = workflows.length;
  // Unread = workflows created since the bell was last opened.
  const unread = seenAt
    ? workflows.filter(
        (w) => new Date(w.created_at).getTime() > new Date(seenAt).getTime(),
      ).length
    : count;

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            void loadWorkflows();
            markSeen();
          }
        }}
        title="My workflows"
        aria-label="My workflows"
        aria-expanded={open}
        className={`relative grid place-items-center rounded-full transition-colors transition-transform ${TRIGGER[variant]}`}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 ? (
          <span className="absolute -right-0 -top-0 grid h-4 min-w-4 place-items-center rounded-full bg-neutral-900 px-1 text-[0.6rem] font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className={`absolute z-40 w-72 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)] ${PANEL[variant]}`}
        >
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3 dark:border-neutral-800">
            <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 font-body">
              My workflows
            </span>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 font-body">
              {count}
            </span>
          </div>
          <div className="max-h-80 overflow-y-auto py-1">
            {loading ? (
              <p className="px-4 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400 font-body">
                Loading…
              </p>
            ) : count === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-neutral-500 dark:text-neutral-400 font-body">
                No workflows yet.
              </p>
            ) : (
              <ul className="flex flex-col">
                {workflows.map((w) => (
                  <li key={w.id}>
                    <button
                      draggable
                      onDragStart={(e) => {
                        // Carry the conversation id so a drop target (e.g. the
                        // Monitoring JSON box) can load this workflow's source.
                        e.dataTransfer.setData(
                          "application/x-velocity-conversation",
                          w.conversationId,
                        );
                        e.dataTransfer.setData("text/plain", w.title);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      onClick={() => openWorkflow(w.conversationId)}
                      className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
                    >
                      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                        <MessageSquare className="h-3.5 w-3.5" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm text-neutral-900 dark:text-neutral-100 font-body">
                          {w.title}
                        </span>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400 font-body">
                          {w.title === w.conversationTitle
                            ? timeAgo(w.created_at)
                            : `${w.conversationTitle} · ${timeAgo(w.created_at)}`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Link
            href="/dashboard/workflows"
            onClick={() => setOpen(false)}
            className="block border-t border-neutral-100 px-4 py-2.5 text-center text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
          >
            View all workflows
          </Link>
        </div>
      ) : null}
    </div>
  );
}
