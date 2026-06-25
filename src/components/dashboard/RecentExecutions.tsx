"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, ChevronRight } from "lucide-react";

import { EXECUTIONS, type Execution } from "@/lib/dashboardData";

const STATUS_STYLES: Record<Execution["status"], string> = {
  Successful: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
  Failed: "bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-400",
  Skipped: "bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400",
};

// "May 3, 2026 4:21 PM" → "May 3, 4:21 PM" — drops the year so the column fits
// the narrow card without clipping.
function compactDate(value: string) {
  return value.replace(/,?\s*\d{4}/, "");
}

export default function RecentExecutions() {
  const [query, setQuery] = useState("");

  const rows = EXECUTIONS.filter((e) =>
    `${e.id} ${e.workflow}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="h-full rounded-2xl border border-black/5 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 font-body">Recent Executions</h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search executions..."
              className="h-9 w-44 rounded-lg border border-neutral-200 bg-white pl-9 pr-3 text-sm text-neutral-800 outline-none transition-colors placeholder:text-neutral-400 focus:border-sky-400 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 dark:placeholder:text-neutral-500 font-body"
            />
          </div>
          <Link
            href="/dashboard/executions"
            className="flex items-center gap-0.5 text-sm font-medium text-sky-500 transition-colors hover:text-sky-600 font-body"
          >
            View All
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="mt-4">
        <table className="w-full table-fixed text-sm font-body">
          <thead>
            <tr className="text-left text-[0.65rem] uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              <th className="w-[14%] pb-2 font-medium">ID</th>
              <th className="w-[30%] pb-2 font-medium">Workflow</th>
              <th className="w-[20%] pb-2 font-medium">Status</th>
              <th className="w-[22%] pb-2 font-medium">Started</th>
              <th className="w-[14%] pb-2 text-right font-medium">Dur.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-neutral-100 dark:border-neutral-800">
                <td className="truncate py-3 pr-2 text-neutral-400 dark:text-neutral-500">{e.id}</td>
                <td className="truncate py-3 pr-2 font-medium text-neutral-900 dark:text-neutral-100">
                  {e.workflow}
                </td>
                <td className="py-3 pr-2">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[e.status]}`}
                  >
                    {e.status}
                  </span>
                </td>
                <td className="truncate py-3 pr-2 text-xs text-neutral-500 dark:text-neutral-400">
                  {compactDate(e.startedAt)}
                </td>
                <td className="py-3 text-right text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                  {e.duration}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-neutral-400">
                  No executions match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
