"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Download } from "lucide-react";

import { getSupabase } from "@/lib/supabase";
import { STATS, EXECUTIONS } from "@/lib/dashboardData";
import StatCard from "@/components/dashboard/StatCard";
import ExecutionTrendChart from "@/components/dashboard/ExecutionTrendChart";
import RevenueChart from "@/components/dashboard/RevenueChart";
import RecentExecutions from "@/components/dashboard/RecentExecutions";

function exportCsv() {
  const header = [
    "ID",
    "Workflow",
    "Status",
    "Started At",
    "Duration",
    "Executions",
    "Success Rate",
  ];
  const lines = EXECUTIONS.map((e) =>
    [
      e.id,
      `"${e.workflow}"`,
      e.status,
      `"${e.startedAt}"`,
      e.duration,
      e.executions,
      e.successRate ?? "",
    ].join(",")
  );
  const csv = [header.join(","), ...lines].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "velocity-executions.csv";
  a.click();
  URL.revokeObjectURL(url);
}

const RANGES = ["Last 7 days", "Last 30 days", "Last 90 days"] as const;

export default function DashboardOverview() {
  const [name, setName] = useState("there");
  const [range, setRange] = useState<(typeof RANGES)[number]>("Last 30 days");
  const [rangeOpen, setRangeOpen] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    supabase?.auth.getSession().then(({ data }) => {
      const email = data.session?.user.email;
      if (email) setName(email.split("@")[0]);
    });
  }, []);

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
          Welcome back, <span className="capitalize">{name}</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setRangeOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted font-body"
            >
              {range}
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
            {rangeOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setRangeOpen(false)}
                />
                <div className="absolute right-0 z-20 mt-1 w-40 rounded-lg border border-border bg-card p-1 shadow-lg">
                  {RANGES.map((r) => (
                    <button
                      key={r}
                      onClick={() => {
                        setRange(r);
                        setRangeOpen(false);
                      }}
                      className={`flex w-full items-center rounded-md px-3 py-1.5 text-left text-sm transition-colors font-body ${
                        r === range
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted font-body"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ExecutionTrendChart />
        </div>
        <RevenueChart />
      </div>

      <div className="mt-4">
        <RecentExecutions />
      </div>
    </div>
  );
}
