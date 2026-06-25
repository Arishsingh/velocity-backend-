"use client";

import { useState } from "react";
import { Info, ChevronDown } from "lucide-react";

import { VOLUME } from "@/lib/dashboardData";

const MAX = 1000;
const Y_TICKS = [1000, 750, 500, 250, 0];
const RANGES = ["Daily", "Weekly", "Monthly"] as const;

export default function ExecutionVolume() {
  const [range, setRange] = useState<(typeof RANGES)[number]>("Daily");
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-full flex-col rounded-2xl border border-black/5 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 font-body">Execution Volume</h2>
          <Info className="h-4 w-4 text-neutral-300 dark:text-neutral-600" />
        </div>
        <div className="relative">
          <button
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
          >
            {range}
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
              <div className="absolute right-0 z-20 mt-1 w-28 rounded-lg border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
                {RANGES.map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      setRange(r);
                      setOpen(false);
                    }}
                    className={`flex w-full rounded-md px-2.5 py-1.5 text-left text-xs transition-colors font-body ${
                      r === range
                        ? "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                        : "text-neutral-500 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-6 flex min-h-[12rem] flex-1 gap-3">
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
            <div className="relative flex h-full items-end gap-2.5">
              {VOLUME.map((v) => (
                <div
                  key={v.date}
                  title={`${v.date}: ${v.value}`}
                  className="flex-1 rounded-t-md bg-gradient-to-b from-sky-300 to-sky-100 transition-opacity hover:from-sky-400 hover:to-sky-200"
                  style={{ height: `${(v.value / MAX) * 100}%` }}
                />
              ))}
            </div>
          </div>
          <div className="mt-2 flex justify-between text-[0.65rem] text-neutral-400 dark:text-neutral-500 font-body">
            {VOLUME.map((v) => (
              <span key={v.date} className="flex-1 text-center">
                {v.date}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
