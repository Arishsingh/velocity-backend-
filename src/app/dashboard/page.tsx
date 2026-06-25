"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ChevronDown,
  Workflow,
  Plus,
  Activity,
  CalendarClock,
  MessageSquare,
  Loader2,
  Sparkles,
  Boxes,
  ArrowRight,
} from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type WorkflowItem = {
  id: string;
  title: string;
  created_at?: string;
  updated_at: string;
};

const RANGES: Record<string, number> = {
  "Last 7 days": 7,
  "Last 30 days": 30,
  "Last 90 days": 90,
};

const ACTIVE_KEY = "velocity_active_conversation";

async function authFetch(path: string): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { headers });
}

function timeAgo(iso: string | undefined, now: number): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.max(0, Math.round((now - then) / 1000));
  if (secs < 60) return "just now";
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return `${Math.round(days / 30)}mo ago`;
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function Dropdown({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-[0.98] dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
      >
        <Calendar className="h-4 w-4 text-neutral-400" />
        {value}
        <ChevronDown className="h-4 w-4 text-neutral-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
            {options.map((o) => (
              <button
                key={o}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
                className={`block w-full px-3.5 py-2 text-left text-sm transition-colors font-body ${
                  o === value
                    ? "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                    : "text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | string;
  icon: typeof Workflow;
}) {
  return (
    <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300">
          <Icon className="h-5 w-5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.7rem] font-medium uppercase tracking-[0.08em] text-neutral-400 dark:text-neutral-500 font-body">
            {label}
          </p>
          <p className="mt-1 text-[1.75rem] font-semibold leading-none tracking-tight text-neutral-900 dark:text-neutral-100 font-body">
            {value}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("Last 30 days");
  // Snapshot "now" once (set on mount) so render stays pure.
  const [now, setNow] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!cancelled) setNow(Date.now());
        const res = await authFetch("/api/conversations");
        const json = await res.json();
        if (!cancelled && res.ok) setWorkflows(json.conversations ?? []);
      } catch {
        // leave empty on failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const days = RANGES[range];

  const stats = useMemo(() => {
    const rangeMs = days * 24 * 60 * 60 * 1000;
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const created = (w: WorkflowItem) =>
      new Date(w.created_at ?? w.updated_at).getTime();

    const total = workflows.length;
    const newInRange = workflows.filter((w) => now - created(w) <= rangeMs).length;
    const activeInRange = workflows.filter(
      (w) => now - new Date(w.updated_at).getTime() <= rangeMs,
    ).length;
    const lastWeek = workflows.filter((w) => now - created(w) <= weekMs).length;
    return { total, newInRange, activeInRange, lastWeek };
  }, [workflows, days, now]);

  // Workflows created per day across the selected range.
  const trend = useMemo(() => {
    const today = startOfDay(new Date(now));
    const firstDay = new Date(today);
    firstDay.setDate(firstDay.getDate() - (days - 1));
    const buckets: { label: string; count: number }[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(firstDay);
      d.setDate(d.getDate() + i);
      buckets.push({
        label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        count: 0,
      });
    }
    for (const w of workflows) {
      const c = startOfDay(new Date(w.created_at ?? w.updated_at));
      const idx = Math.round((c.getTime() - firstDay.getTime()) / 86_400_000);
      if (idx >= 0 && idx < buckets.length) buckets[idx].count += 1;
    }
    return buckets;
  }, [workflows, days, now]);

  const maxCount = Math.max(1, ...trend.map((b) => b.count));
  const recent = workflows.slice(0, 8);

  function openWorkflow(id: string) {
    try {
      localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // ignore
    }
    router.push("/dashboard/workflows");
  }

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground font-body">
          Overview
        </h1>
        <Dropdown options={Object.keys(RANGES)} value={range} onChange={setRange} />
      </div>

      {loading ? (
        <div className="mt-10 flex items-center gap-2 text-sm text-muted-foreground font-body">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading your workflows…
        </div>
      ) : (
        <>
          {/* Stat cards */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total Workflows" value={stats.total} icon={Workflow} />
            <StatCard label={`New (${range.toLowerCase()})`} value={stats.newInRange} icon={Plus} />
            <StatCard label={`Active (${range.toLowerCase()})`} value={stats.activeInRange} icon={Activity} />
            <StatCard label="New this week" value={stats.lastWeek} icon={CalendarClock} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Creation trend */}
            <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900 lg:col-span-2">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground font-body">
                    Workflows created
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground font-body">
                    {range}
                  </p>
                </div>
                <span className="text-sm font-medium text-muted-foreground font-body">
                  {stats.newInRange} created
                </span>
              </div>

              {stats.total === 0 ? (
                <p className="mt-10 text-center text-sm text-muted-foreground font-body">
                  No workflows yet. Build one in the Workflow Planner or Workflows
                  chat.
                </p>
              ) : (
                <>
                  <div className="relative mt-6 h-48">
                    {/* gridlines */}
                    <div className="absolute inset-0 flex flex-col justify-between">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="border-t border-border/50" />
                      ))}
                    </div>
                    <span className="absolute -top-1.5 left-0 text-[0.6rem] text-muted-foreground font-body">
                      {maxCount}
                    </span>
                    {/* bars */}
                    <div className="relative flex h-full items-end gap-1">
                      {trend.map((b, i) => (
                        <div
                          key={i}
                          className="group relative flex h-full flex-1 items-end"
                          title={`${b.label}: ${b.count}`}
                        >
                          <div className="absolute inset-0 rounded bg-muted/40 opacity-0 transition-opacity group-hover:opacity-100" />
                          <div
                            className="relative w-full rounded-t bg-sky-400/80 transition-all dark:bg-sky-500/70"
                            style={{
                              height: `${(b.count / maxCount) * 100}%`,
                              minHeight: b.count > 0 ? "6px" : "0",
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2 flex justify-between text-[0.65rem] text-muted-foreground font-body">
                    <span>{trend[0]?.label}</span>
                    <span>{trend[Math.floor(trend.length / 2)]?.label}</span>
                    <span>{trend[trend.length - 1]?.label}</span>
                  </div>
                </>
              )}
            </div>

            {/* Recent workflows */}
            <div className="rounded-2xl border border-black/5 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
              <h2 className="text-base font-semibold text-foreground font-body">
                Recent workflows
              </h2>
              {recent.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground font-body">
                  Nothing here yet.
                </p>
              ) : (
                <ul className="mt-4 flex flex-col gap-1">
                  {recent.map((w) => (
                    <li key={w.id}>
                      <button
                        onClick={() => openWorkflow(w.id)}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
                      >
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                          <MessageSquare className="h-3.5 w-3.5" />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm text-foreground font-body">
                            {w.title}
                          </span>
                          <span className="text-xs text-muted-foreground font-body">
                            {timeAgo(w.updated_at, now)}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Quick actions */}
          <div className="mt-6">
            <h2 className="text-base font-semibold text-foreground font-body">
              Quick actions
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  label: "Build a workflow",
                  desc: "Generate it in the chat",
                  icon: MessageSquare,
                  href: "/dashboard/workflows",
                },
                {
                  label: "Plan a workflow",
                  desc: "Approaches, steps, docs",
                  icon: Sparkles,
                  href: "/dashboard/ai-assistant",
                },
                {
                  label: "Browse integrations",
                  desc: "Learn any n8n node",
                  icon: Boxes,
                  href: "/dashboard/integrations",
                },
                {
                  label: "Monitor a workflow",
                  desc: "Find what broke & why",
                  icon: Activity,
                  href: "/dashboard/monitoring",
                },
              ].map((a) => (
                <button
                  key={a.label}
                  onClick={() => router.push(a.href)}
                  className="group flex items-center gap-3 rounded-2xl border border-black/5 bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:bg-neutral-50 dark:border-white/10 dark:bg-neutral-900 dark:hover:bg-neutral-800"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300">
                    <a.icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium text-foreground font-body">
                      {a.label}
                    </span>
                    <span className="truncate text-xs text-muted-foreground font-body">
                      {a.desc}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
