"use client";

import Link from "next/link";
import { Info, Sparkles, ChevronRight } from "lucide-react";

import { REVENUE, TOTAL_REVENUE } from "@/lib/dashboardData";

const MAX = 5000;
const Y_TICKS = [5000, 4000, 3000, 2000, 1000, 0];

export default function RevenueChart() {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
          Revenue Breakdown
        </h2>
        <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
      </div>

      <div className="mt-4 flex items-start justify-between">
        <div>
          <p className="text-xs text-muted-foreground font-body">Total Revenue</p>
          <p className="text-2xl font-semibold tracking-tight text-foreground font-body">
            {TOTAL_REVENUE}
          </p>
        </div>
      </div>

      <Link
        href="/dashboard/ai-assistant"
        className="mt-4 flex w-full items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted font-body"
      >
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-foreground" />
          Get AI insights for better performance
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>

      {REVENUE.length === 0 ? (
        <div className="mt-6 grid h-48 place-items-center rounded-lg border border-dashed border-border text-center">
          <p className="text-sm text-muted-foreground font-body">
            No revenue data yet.
          </p>
        </div>
      ) : (
        <div className="mt-6 flex gap-3">
          <div className="flex flex-col justify-between py-1 text-[0.65rem] text-muted-foreground font-body">
            {Y_TICKS.map((t) => (
              <span key={t}>{t >= 1000 ? `${t / 1000}K` : t}</span>
            ))}
          </div>
          <div className="flex-1">
            <div className="flex h-48 items-end gap-[6px]">
              {REVENUE.map((v, i) => (
                <div
                  key={i}
                  title={`$${v.toLocaleString()}`}
                  className="flex-1 rounded-t bg-foreground/85 transition-colors hover:bg-foreground"
                  style={{ height: `${(v / MAX) * 100}%` }}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[0.65rem] text-muted-foreground font-body">
              <span>6 May</span>
              <span>4 Jun 2025</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
