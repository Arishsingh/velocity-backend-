"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Boxes,
  Calendar,
  CalendarClock,
  ChevronDown,
  Clock3,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { getSupabase } from "@/lib/supabase";

type WorkflowItem = {
  id: string;
  conversationId: string;
  title: string;
  conversationTitle: string;
  created_at: string;
};

const RANGES: Record<string, number> = {
  "Last 7 days": 7,
  "Last 30 days": 30,
  "Last 90 days": 90,
};

const WORKFLOWS_UPDATED_EVENT = "velocity:workflows-updated";
const ACTIVE_KEY = "velocity_active_conversation";

const PANEL_CLASS =
  "relative overflow-hidden rounded-2xl border border-black/5 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900";

const QUICK_ACTIONS: Array<{
  label: string;
  desc: string;
  icon: LucideIcon;
  href: string;
}> = [
  {
    label: "Build a workflow",
    desc: "Generate it directly in chat",
    icon: MessageSquare,
    href: "/dashboard/workflows",
  },
  {
    label: "Plan a workflow",
    desc: "Map the approach before building",
    icon: Sparkles,
    href: "/dashboard/ai-assistant",
  },
  {
    label: "Browse integrations",
    desc: "Search nodes and service capabilities",
    icon: Boxes,
    href: "/dashboard/integrations",
  },
  {
    label: "Monitor a workflow",
    desc: "Inspect failures and runtime issues",
    icon: Activity,
    href: "/dashboard/monitoring",
  },
];

async function authFetch(path: string): Promise<Response> {
  const supabase = getSupabase();
  const token = supabase
    ? (await supabase.auth.getSession()).data.session?.access_token
    : undefined;
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(path, { headers });
}

function timeAgo(iso: string, now: number): string {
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

function startOfDay(value: Date) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatBarDate(label: string) {
  const [month, day] = label.split(" ");
  return { month, day };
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
        onClick={() => setOpen((current) => !current)}
        className="flex h-11 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-[0.98] dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
      >
        <Calendar className="h-4 w-4 text-neutral-400" />
        {value}
        <ChevronDown className="h-4 w-4 text-neutral-400" />
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-48 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
            {options.map((option) => (
              <button
                key={option}
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className={`block w-full px-4 py-2 text-left text-sm transition-colors font-body ${
                  option === value
                    ? "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                    : "text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function OverviewStatCard({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: number;
  note: string;
  icon: LucideIcon;
}) {
  return (
    <div className={`${PANEL_CLASS} p-5`}>
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-sky-400/45 via-white/10 to-transparent" />
      <div className="flex items-start justify-between gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
          <Icon className="h-5 w-5" strokeWidth={2} />
        </span>
        <span className="text-[0.65rem] uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500 font-body">
          {note}
        </span>
      </div>
      <div className="mt-7">
        <p className="text-[0.72rem] font-medium uppercase tracking-[0.12em] text-neutral-400 dark:text-neutral-500 font-body">
          {label}
        </p>
        <p className="mt-2 text-4xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 font-body">
          {value}
        </p>
      </div>
    </div>
  );
}

function QuickActionCard({
  label,
  desc,
  icon: Icon,
  onClick,
}: {
  label: string;
  desc: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`group ${PANEL_CLASS} flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800`}
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
        <Icon className="h-5 w-5" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground font-body">{label}</span>
        <span className="mt-1 block text-xs text-muted-foreground font-body">{desc}</span>
      </span>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-all group-hover:bg-neutral-100 group-hover:text-foreground dark:group-hover:bg-neutral-700">
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState("Last 30 days");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;

    async function loadWorkflows() {
      try {
        const res = await authFetch("/api/workflows");
        const json = await res.json();
        if (!cancelled && res.ok) {
          setWorkflows(json.workflows ?? []);
          setNow(Date.now());
        }
      } catch {
        if (!cancelled) setNow(Date.now());
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadWorkflows();

    function refreshWorkflows() {
      void loadWorkflows();
    }

    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    window.addEventListener("focus", refreshWorkflows);
    window.addEventListener(WORKFLOWS_UPDATED_EVENT, refreshWorkflows);

    return () => {
      cancelled = true;
      window.clearInterval(clock);
      window.removeEventListener("focus", refreshWorkflows);
      window.removeEventListener(WORKFLOWS_UPDATED_EVENT, refreshWorkflows);
    };
  }, []);

  const days = RANGES[range];

  const stats = useMemo(() => {
    const rangeMs = days * 24 * 60 * 60 * 1000;
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const inRange = workflows.filter(
      (workflow) => now - new Date(workflow.created_at).getTime() <= rangeMs,
    );
    const activeThreads = new Set(inRange.map((workflow) => workflow.conversationId)).size;
    const lastWeek = workflows.filter(
      (workflow) => now - new Date(workflow.created_at).getTime() <= weekMs,
    ).length;

    return {
      total: workflows.length,
      newInRange: inRange.length,
      activeThreads,
      lastWeek,
    };
  }, [days, now, workflows]);

  const trend = useMemo(() => {
    const today = startOfDay(new Date(now));
    const firstDay = new Date(today);
    firstDay.setDate(firstDay.getDate() - (days - 1));

    const buckets = Array.from({ length: days }, (_, index) => {
      const date = new Date(firstDay);
      date.setDate(date.getDate() + index);
      return {
        label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        count: 0,
      };
    });

    workflows.forEach((workflow) => {
      const createdAt = startOfDay(new Date(workflow.created_at));
      const index = Math.round((createdAt.getTime() - firstDay.getTime()) / 86_400_000);
      if (index >= 0 && index < buckets.length) buckets[index].count += 1;
    });

    return buckets;
  }, [days, now, workflows]);

  const peakDay = useMemo(() => {
    return trend.reduce(
      (best, bucket) => (bucket.count > best.count ? bucket : best),
      trend[0] ?? { label: "", count: 0 },
    );
  }, [trend]);

  const recent = workflows.slice(0, 5);
  const maxCount = Math.max(1, ...trend.map((bucket) => bucket.count));
  const averagePerDay = stats.newInRange > 0 ? (stats.newInRange / days).toFixed(1) : "0.0";

  function openWorkflow(conversationId: string) {
    try {
      sessionStorage.setItem(ACTIVE_KEY, conversationId);
      localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // ignore storage errors
    }
    router.push("/dashboard/workflows");
  }

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-start">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-neutral-400 dark:bg-neutral-900/70 dark:text-neutral-500 font-body">
            <Workflow className="h-3.5 w-3.5 text-sky-400" />
            Workflow analytics
          </div>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground font-body sm:text-4xl">
            Overview
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground font-body">
            Track what you have generated recently, spot active workflow threads,
            and jump back into the work that still needs attention.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 xl:justify-end">
          <Dropdown options={Object.keys(RANGES)} value={range} onChange={setRange} />
          <button
            onClick={() => router.push("/dashboard/workflows")}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-black transition-opacity hover:opacity-90 dark:bg-neutral-100 dark:text-neutral-900 font-body"
          >
            <Plus className="h-4 w-4" />
            Build workflow
          </button>
        </div>
      </div>

      {loading ? (
        <div className="mt-10 flex items-center gap-2 text-sm text-muted-foreground font-body">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading your workflows...
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <OverviewStatCard
              label="Total workflows"
              value={stats.total}
              note="All time"
              icon={Workflow}
            />
            <OverviewStatCard
              label="New workflows"
              value={stats.newInRange}
              note={range}
              icon={Plus}
            />
            <OverviewStatCard
              label="Active threads"
              value={stats.activeThreads}
              note={range}
              icon={Activity}
            />
            <OverviewStatCard
              label="New this week"
              value={stats.lastWeek}
              note="Last 7 days"
              icon={CalendarClock}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.85fr)_minmax(320px,0.95fr)]">
            <section className={`${PANEL_CLASS} p-6`}>
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-sky-400/45 via-white/10 to-transparent" />
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground font-body">
                    Workflow creation pace
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground font-body">
                    New workflow JSON generated over {range.toLowerCase()}.
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500 font-body">
                    Total in range
                  </p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight text-foreground font-body">
                    {stats.newInRange}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-5 border-y border-border/60 py-4 sm:grid-cols-3">
                <div>
                  <p className="text-[0.68rem] uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500 font-body">
                    Avg / day
                  </p>
                  <p className="mt-2 text-xl font-semibold text-foreground font-body">
                    {averagePerDay}
                  </p>
                </div>
                <div>
                  <p className="text-[0.68rem] uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500 font-body">
                    Peak day
                  </p>
                  <p className="mt-2 text-xl font-semibold text-foreground font-body">
                    {peakDay.count > 0 ? peakDay.label : "--"}
                  </p>
                </div>
                <div>
                  <p className="text-[0.68rem] uppercase tracking-[0.14em] text-neutral-400 dark:text-neutral-500 font-body">
                    Peak volume
                  </p>
                  <p className="mt-2 text-xl font-semibold text-foreground font-body">
                    {peakDay.count}
                  </p>
                </div>
              </div>

              {stats.total === 0 ? (
                <div className="grid min-h-[20rem] place-items-center text-center">
                  <div className="max-w-sm">
                    <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                      <Workflow className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-foreground font-body">
                      Nothing generated yet
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground font-body">
                      Build your first workflow from the chat or the planner and
                      the dashboard will start charting activity here.
                    </p>
                    <button
                      onClick={() => router.push("/dashboard/workflows")}
                      className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-200 px-4 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
                    >
                      Open workflows
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mt-6 flex h-64 items-end gap-2">
                    {trend.map((bucket, index) => {
                      const height = `${(bucket.count / maxCount) * 100}%`;
                      const { month, day } = formatBarDate(bucket.label);
                      const isPeak = bucket.count === peakDay.count && bucket.count > 0;
                      const isLatest = index === trend.length - 1;

                      return (
                        <div
                          key={`${bucket.label}-${index}`}
                          className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
                          title={`${bucket.label}: ${bucket.count}`}
                        >
                          <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                            {[0, 1, 2, 3].map((line) => (
                              <span key={line} className="h-px bg-border/60" />
                            ))}
                          </div>
                          <div className="relative z-10 flex min-h-[10.5rem] items-end">
                            <div
                              className={`w-full rounded-t-[10px] transition-all duration-200 ${
                                isPeak || isLatest
                                  ? "bg-sky-500 dark:bg-sky-500"
                                  : "bg-sky-500/55 dark:bg-sky-500/50"
                              } ${bucket.count === 0 ? "opacity-35" : ""}`}
                              style={{
                                height,
                                minHeight: bucket.count > 0 ? "10px" : "2px",
                              }}
                            />
                          </div>
                          <div className="relative z-10 mt-3 flex flex-col items-center text-center">
                            <span className="text-[0.62rem] uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-500 font-body">
                              {month}
                            </span>
                            <span className="mt-1 text-xs text-neutral-400 dark:text-neutral-400 font-body">
                              {day}
                            </span>
                          </div>
                          {bucket.count > 0 ? (
                            <span className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-full border border-white/10 bg-neutral-950 px-2 py-1 text-[0.65rem] text-neutral-200 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 font-body">
                              {bucket.count}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            <section className={`${PANEL_CLASS} p-6`}>
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-sky-400/45 via-white/10 to-transparent" />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-foreground font-body">
                    Recent workflows
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground font-body">
                    Jump back into the latest generated workflow threads.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[0.68rem] uppercase tracking-[0.14em] text-neutral-400 dark:bg-neutral-950 dark:text-neutral-500 font-body">
                  {recent.length} showing
                </span>
              </div>

              {recent.length === 0 ? (
                <div className="grid min-h-[20rem] place-items-center text-center">
                  <div className="max-w-xs">
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                      <Clock3 className="h-5 w-5" />
                    </div>
                    <p className="mt-4 text-sm leading-6 text-muted-foreground font-body">
                      Once workflows are generated, the newest ones will appear
                      here with fast links back to the chat thread.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex flex-col">
                  {recent.map((workflow, index) => (
                    <button
                      key={workflow.id}
                      onClick={() => openWorkflow(workflow.conversationId)}
                      className={`group flex w-full items-start gap-4 px-1 py-4 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800 ${
                        index > 0 ? "border-t border-border/60" : ""
                      }`}
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                        <MessageSquare className="h-4.5 w-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground font-body">
                          {workflow.title}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground font-body">
                          {workflow.title === workflow.conversationTitle
                            ? timeAgo(workflow.created_at, now)
                            : `${workflow.conversationTitle} · ${timeAgo(workflow.created_at, now)}`}
                        </span>
                      </span>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-foreground font-body">
                  Quick actions
                </h2>
                <p className="mt-1 text-sm text-muted-foreground font-body">
                  Shortcuts into the most common workflow tasks.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-4">
              {QUICK_ACTIONS.map((action) => (
                <QuickActionCard
                  key={action.label}
                  label={action.label}
                  desc={action.desc}
                  icon={action.icon}
                  onClick={() => router.push(action.href)}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
