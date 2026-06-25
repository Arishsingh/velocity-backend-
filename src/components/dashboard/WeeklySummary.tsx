"use client";

import { Info, Download, ArrowUp } from "lucide-react";

import { WEEKLY } from "@/lib/dashboardData";

const MAX = 1000;
const Y_TICKS = [1000, 750, 500, 250, 0];

const N = WEEKLY.length;
const x = (i: number) => (N === 1 ? 0 : (i / (N - 1)) * 100);
const y = (v: number) => (1 - v / MAX) * 100;

function pts(key: "successful" | "failed") {
  return WEEKLY.map((p, i) => `${x(i)},${y(p[key])}`).join(" ");
}

function download() {
  const header = ["Date", "Successful", "Failed"];
  const lines = WEEKLY.map((p) => [p.date, p.successful, p.failed].join(","));
  const csv = [header.join(","), ...lines].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "weekly-summary.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function WeeklySummary() {
  return (
    <div className="flex h-full flex-col rounded-2xl border border-black/5 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 font-body">Weekly Summary</h2>
          <Info className="h-4 w-4 text-neutral-300 dark:text-neutral-600" />
        </div>
        <button
          onClick={download}
          title="Download CSV"
          aria-label="Download CSV"
          className="grid h-8 w-8 place-items-center rounded-lg border border-neutral-200 bg-white text-sky-500 transition-colors hover:bg-neutral-50 active:scale-[0.97] dark:border-neutral-800 dark:bg-neutral-950 dark:text-sky-400 dark:hover:bg-neutral-800"
        >
          <Download className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1.5 text-xs text-neutral-500 dark:text-neutral-400 font-body">
          <span className="flex items-center gap-2">
            <span className="h-0.5 w-5 rounded-full bg-sky-400" /> Successful Executions
          </span>
          <span className="flex items-center gap-2">
            <span className="h-0 w-5 border-t-2 border-dashed border-sky-300" /> Failed Executions
          </span>
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-0.5 text-sm font-medium text-emerald-600 font-body">
            <ArrowUp className="h-3.5 w-3.5" />
            14.3%
          </p>
          <p className="text-xs text-neutral-400 dark:text-neutral-500 font-body">vs previous 7 days</p>
        </div>
      </div>

      <div className="mt-4 flex min-h-[11rem] flex-1 gap-3">
        <div className="flex flex-col justify-between py-0.5 text-[0.65rem] text-neutral-400 dark:text-neutral-500 font-body">
          {Y_TICKS.map((t) => (
            <span key={t}>{t >= 1000 ? `${t / 1000}K` : t}</span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <div className="absolute inset-0 flex flex-col justify-between">
              {Y_TICKS.map((t) => (
                <span key={t} className="h-px w-full bg-neutral-100 dark:bg-neutral-800" />
              ))}
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              <polyline
                points={pts("failed")}
                fill="none"
                stroke="#7dd3fc"
                strokeWidth={2}
                strokeDasharray="4 4"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={pts("successful")}
                fill="none"
                stroke="#38a3f0"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {WEEKLY.map((p, i) => (
              <span
                key={p.date}
                className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#38a3f0] dark:border-neutral-900"
                style={{ left: `${x(i)}%`, top: `${y(p.successful)}%` }}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[0.65rem] text-neutral-400 dark:text-neutral-500 font-body">
            {WEEKLY.map((p) => (
              <span key={p.date}>{p.date}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
