"use client";

import { useState } from "react";
import { Info } from "lucide-react";

import { TREND } from "@/lib/dashboardData";

const TABS = ["Daily", "Weekly", "Monthly"] as const;
const MAX = 1200;
const Y_TICKS = [1200, 900, 600, 300, 0];

function formatTick(v: number) {
  return v >= 1000 ? `${v / 1000}K` : `${v}`;
}

export default function ExecutionTrendChart() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Daily");
  const [hover, setHover] = useState<number | null>(null);

  const labelEvery = 3;
  const totalExecutions = TREND.reduce(
    (sum, p) => sum + p.successful + p.failed + p.skipped,
    0
  );

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
          Execution Trend
        </h2>
        <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
      </div>

      <div className="mt-4 flex items-start justify-between">
        <div>
          <p className="text-xs text-muted-foreground font-body">
            Total Executions
          </p>
          <p className="text-2xl font-semibold tracking-tight text-foreground font-body">
            {totalExecutions.toLocaleString()}
          </p>
        </div>

        <div className="hidden items-center gap-4 text-xs text-muted-foreground font-body sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-foreground" /> Successful
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-neutral-400" /> Failed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-neutral-300" /> Skipped
          </span>
        </div>

        <div className="flex rounded-lg border border-border bg-background p-0.5">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors font-body ${
                tab === t
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {TREND.length === 0 ? (
        <div className="mt-6 grid h-56 place-items-center rounded-lg border border-dashed border-border text-center">
          <p className="text-sm text-muted-foreground font-body">
            No executions yet — run a workflow to see its trend here.
          </p>
        </div>
      ) : (
      <div className="mt-6 flex gap-3">
        <div className="flex flex-col justify-between py-1 text-[0.65rem] text-muted-foreground font-body">
          {Y_TICKS.map((t) => (
            <span key={t}>{formatTick(t)}</span>
          ))}
        </div>

        <div className="relative flex-1">
          <div className="flex h-56 items-end gap-[6px]">
            {TREND.map((p, i) => {
              const total = p.successful + p.failed + p.skipped;
              const active = hover === i;
              return (
                <div
                  key={i}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  className="group relative flex flex-1 flex-col justify-end"
                >
                  <div
                    className="flex w-full flex-col justify-end overflow-hidden rounded-t"
                    style={{ height: `${(total / MAX) * 100}%` }}
                  >
                    <span
                      className="w-full bg-neutral-300"
                      style={{ height: `${(p.skipped / total) * 100}%` }}
                    />
                    <span
                      className="w-full bg-neutral-400"
                      style={{ height: `${(p.failed / total) * 100}%` }}
                    />
                    <span
                      className={`w-full ${active ? "bg-foreground" : "bg-foreground/85"}`}
                      style={{ height: `${(p.successful / total) * 100}%` }}
                    />
                  </div>

                  {active && (
                    <div className="absolute bottom-full left-1/2 z-10 mb-2 w-40 -translate-x-1/2 rounded-xl border border-border bg-card p-3 shadow-lg">
                      <p className="text-xs font-medium text-foreground font-body">
                        {p.date} 2025
                      </p>
                      <div className="mt-2 flex flex-col gap-1 text-xs font-body">
                        <Row label="Successful" value={p.successful} dot="bg-foreground" />
                        <Row label="Failed" value={p.failed} dot="bg-neutral-400" />
                        <Row label="Skipped" value={p.skipped} dot="bg-neutral-300" />
                        <div className="mt-1 flex items-center justify-between border-t border-border pt-1 font-medium text-foreground">
                          <span>Total</span>
                          <span>{total}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-2 flex gap-[6px] text-[0.65rem] text-muted-foreground font-body">
            {TREND.map((p, i) => (
              <span key={i} className="flex-1 text-center">
                {i % labelEvery === 0 ? p.date : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  dot,
}: {
  label: string;
  value: number;
  dot: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </span>
      <span className="text-foreground">{value}</span>
    </div>
  );
}
