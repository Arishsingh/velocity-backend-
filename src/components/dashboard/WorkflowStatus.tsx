"use client";

import { Info } from "lucide-react";

import { WORKFLOW_STATUS } from "@/lib/dashboardData";

const SEGMENT_STYLES: Record<string, { bar: string; dot: string }> = {
  Successful: { bar: "bg-gradient-to-b from-sky-300 to-sky-200", dot: "bg-sky-400" },
  Failed: { bar: "bg-gradient-to-b from-sky-400/80 to-sky-300/80", dot: "bg-slate-800" },
  Skipped: { bar: "bg-gradient-to-b from-sky-200 to-sky-100", dot: "bg-sky-200" },
};

export default function WorkflowStatus() {
  const { runningNow, segments } = WORKFLOW_STATUS;

  return (
    <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex items-center gap-1.5">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 font-body">Workflow Status</h2>
        <Info className="h-4 w-4 text-neutral-300 dark:text-neutral-600" />
      </div>

      <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400 font-body">
        Running now: <span className="font-semibold text-neutral-900 dark:text-neutral-100">{runningNow}</span>
      </p>

      {/* segmented bar */}
      <div className="mt-4 flex h-20 gap-1 overflow-hidden rounded-xl">
        {segments.map((s) => (
          <div
            key={s.label}
            className={`grid place-items-center ${SEGMENT_STYLES[s.label].bar}`}
            style={{ flexBasis: `${s.pct}%` }}
          >
            <span className="text-sm font-semibold text-white drop-shadow-sm font-body">
              {s.pct}%
            </span>
          </div>
        ))}
      </div>

      {/* legend */}
      <div className="mt-5 grid grid-cols-3 gap-3">
        {segments.map((s) => (
          <div key={s.label}>
            <p className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 font-body">
              <span className={`h-2 w-2 rounded-full ${SEGMENT_STYLES[s.label].dot}`} />
              {s.label}
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 font-body">
                {s.value.toLocaleString()}
              </span>
              <span className="text-xs text-neutral-400 dark:text-neutral-500 font-body">{s.pct}%</span>
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
