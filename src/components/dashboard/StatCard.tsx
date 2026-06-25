import { ArrowUp, ArrowDown, Play, CircleCheck, CircleX, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { StatCardData } from "@/lib/dashboardData";

const ICONS: Record<StatCardData["icon"], LucideIcon> = {
  play: Play,
  check: CircleCheck,
  x: CircleX,
  trend: TrendingUp,
};

export default function StatCard({ label, value, change, direction, icon }: StatCardData) {
  const Icon = ICONS[icon];
  const up = direction === "up";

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
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-[1.75rem] font-semibold leading-none tracking-tight text-neutral-900 dark:text-neutral-100 font-body">
              {value}
            </p>
            {change && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium font-body ${
                  up
                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
                    : "bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-400"
                }`}
              >
                {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                {change}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-neutral-400 dark:text-neutral-500 font-body">vs previous 30 days</p>
        </div>
      </div>
    </div>
  );
}
