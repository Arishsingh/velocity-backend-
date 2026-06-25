"use client";

import { useState } from "react";
import { Info } from "lucide-react";

import { TREND, TOTAL_EXECUTIONS } from "@/lib/dashboardData";
import { useIsDark } from "@/hooks/useIsDark";

const TABS = ["Daily", "Weekly", "Monthly"] as const;
const MAX = 1000;
const Y_TICKS = [1000, 750, 500, 250, 0];

const SERIES = [
  { key: "successful", label: "Successful", color: "#38a3f0", darkColor: "#38a3f0", dot: "bg-[#38a3f0]" },
  { key: "failed", label: "Failed", color: "#1e293b", darkColor: "#cbd5e1", dot: "bg-[#1e293b] dark:bg-[#cbd5e1]" },
  { key: "skipped", label: "Skipped", color: "#b9def8", darkColor: "#b9def8", dot: "bg-[#b9def8]" },
] as const;

const N = TREND.length;
const x = (i: number) => (N === 1 ? 0 : (i / (N - 1)) * 100);
const y = (v: number) => (1 - v / MAX) * 100;

function points(key: (typeof SERIES)[number]["key"]) {
  return TREND.map((p, i) => `${x(i)},${y(p[key])}`).join(" ");
}

export default function ExecutionTrendChart() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Daily");
  const [hover, setHover] = useState<number | null>(null);
  const isDark = useIsDark();
  const colorOf = (s: (typeof SERIES)[number]) => (isDark ? s.darkColor : s.color);

  return (
    <div className="rounded-2xl border border-black/5 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 font-body">Execution Trends</h2>
          <Info className="h-4 w-4 text-neutral-300 dark:text-neutral-600" />
        </div>
        <div className="flex rounded-full bg-neutral-100 p-0.5 dark:bg-neutral-800">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors font-body ${
                tab === t
                  ? "bg-white text-sky-500 shadow-sm dark:bg-neutral-700 dark:text-sky-400"
                  : "text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-neutral-400 dark:text-neutral-500 font-body">Total Executions</p>
          <p className="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 font-body">
            {TOTAL_EXECUTIONS}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400 font-body">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${s.dot}`} /> {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <div className="flex h-56 flex-col justify-between py-0.5 text-[0.65rem] text-neutral-400 dark:text-neutral-500 font-body">
          {Y_TICKS.map((t) => (
            <span key={t}>{t >= 1000 ? `${t / 1000}K` : t}</span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-56">
            {/* gridlines */}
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
              {hover !== null && (
                <line
                  x1={x(hover)}
                  x2={x(hover)}
                  y1={0}
                  y2={100}
                  stroke="#cbd5e1"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {SERIES.map((s) => (
                <polyline
                  key={s.key}
                  points={points(s.key)}
                  fill="none"
                  stroke={colorOf(s)}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>

            {/* data dots */}
            {SERIES.map((s) =>
              TREND.map((p, i) => (
                <span
                  key={`${s.key}-${i}`}
                  className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white dark:border-neutral-900"
                  style={{
                    left: `${x(i)}%`,
                    top: `${y(p[s.key])}%`,
                    backgroundColor: colorOf(s),
                    opacity: hover === null || hover === i ? 1 : 0.35,
                  }}
                />
              ))
            )}

            {/* hover hit areas */}
            <div className="absolute inset-0 flex">
              {TREND.map((_, i) => (
                <button
                  key={i}
                  className="h-full flex-1"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  aria-label={`Day ${i + 1}`}
                />
              ))}
            </div>

            {/* tooltip */}
            {hover !== null && (
              <div
                className="pointer-events-none absolute z-10 w-44 rounded-xl border border-neutral-200 bg-white p-3 shadow-lg dark:border-neutral-700 dark:bg-neutral-800"
                style={{
                  left: `${x(hover)}%`,
                  top: `${y(TREND[hover].successful)}%`,
                  transform: `translate(${hover === 0 ? "0" : hover === N - 1 ? "-100%" : "-50%"}, calc(-100% - 10px))`,
                }}
              >
                <p className="text-xs font-medium text-neutral-700 dark:text-neutral-200 font-body">
                  {TREND[hover].date}, 2026
                </p>
                <div className="mt-2 flex flex-col gap-1.5 text-xs font-body">
                  {SERIES.map((s) => (
                    <div key={s.key} className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                        <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                        {s.label}
                      </span>
                      <span className="font-medium text-neutral-900 dark:text-neutral-100">{TREND[hover][s.key]}</span>
                    </div>
                  ))}
                  <div className="mt-1 flex items-center justify-between border-t border-neutral-100 pt-1.5 font-medium text-neutral-900 dark:border-neutral-700 dark:text-neutral-100">
                    <span>Total</span>
                    <span>
                      {TREND[hover].successful + TREND[hover].failed + TREND[hover].skipped}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex justify-between text-[0.65rem] text-neutral-400 dark:text-neutral-500 font-body">
            {TREND.map((p) => (
              <span key={p.date}>{p.date}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
