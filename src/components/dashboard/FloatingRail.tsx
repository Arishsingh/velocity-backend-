"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Maximize,
  Bell,
  Globe,
  MessageSquare,
  LayoutGrid,
  Share2,
  Play,
  LayoutTemplate,
  Activity,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type RailItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
};

type Workflow = { id: string; title: string; updated_at: string };

// Same key the workflows page reads on mount to re-open a specific chat.
const ACTIVE_KEY = "velocity_active_conversation";

function toggleFullscreen() {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.();
}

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

function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Load the workflows the user has built (conversations), newest first.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch("/api/conversations");
        const json = await res.json();
        if (!cancelled && res.ok) setWorkflows(json.conversations ?? []);
      } catch {
        // leave the list empty on failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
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
  function openWorkflow(id: string) {
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // ignore storage errors
    }
    setOpen(false);
    router.push("/dashboard/workflows");
  }

  const count = workflows.length;

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="My workflows"
        aria-label="My workflows"
        aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-full text-neutral-600 transition-colors transition-transform hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.94] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
      >
        <Bell className="h-[18px] w-[18px]" />
        {count > 0 ? (
          <span className="absolute -right-0 -top-0 grid h-4 min-w-4 place-items-center rounded-full bg-neutral-900 px-1 text-[0.6rem] font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-12 top-0 z-40 w-72 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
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
                      onClick={() => openWorkflow(w.id)}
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
                          {timeAgo(w.updated_at)}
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

export default function FloatingRail() {
  const items: RailItem[] = [
    { label: "Fullscreen", icon: Maximize, onClick: toggleFullscreen },
    { label: "Dashboard", icon: LayoutGrid, href: "/dashboard" },
    { label: "Workflows", icon: Share2, href: "/dashboard/workflows" },
    { label: "Executions", icon: Play, href: "/dashboard/executions" },
    { label: "Templates", icon: LayoutTemplate, href: "/dashboard/templates" },
    { label: "Monitoring", icon: Activity, href: "/dashboard/monitoring" },
    { label: "AI Assistant", icon: Sparkles, href: "/dashboard/ai-assistant" },
    { label: "Integrations", icon: Globe, href: "/dashboard/integrations" },
  ];

  return (
    <div className="pointer-events-none fixed left-4 top-1/2 z-30 hidden -translate-y-1/2 md:block">
      <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-full border border-neutral-200 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.06)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {items.map(({ label, icon: Icon, href, onClick }, idx) => {
          const inner = (
            <span className="relative grid h-10 w-10 place-items-center rounded-full text-neutral-600 transition-colors transition-transform hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.94] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100">
              <Icon className="h-[18px] w-[18px]" />
            </span>
          );
          const node = href ? (
            <Link key={label} href={href} title={label} aria-label={label}>
              {inner}
            </Link>
          ) : (
            <button key={label} onClick={onClick} title={label} aria-label={label}>
              {inner}
            </button>
          );
          // Place the notification bell directly below Fullscreen (the first item).
          return idx === 0 ? (
            <Fragment key={label}>
              {node}
              <NotificationBell />
            </Fragment>
          ) : (
            node
          );
        })}
      </div>
    </div>
  );
}
