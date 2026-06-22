"use client";

import { useState } from "react";
import Link from "next/link";
import { Search, MoreHorizontal, ChevronRight } from "lucide-react";

import { EXECUTIONS, type Execution } from "@/lib/dashboardData";

const STATUS_STYLES: Record<Execution["status"], string> = {
  Success: "bg-emerald-50 text-emerald-700",
  Failed: "bg-red-50 text-red-600",
  Skipped: "bg-muted text-muted-foreground",
};

export default function RecentExecutions() {
  const [query, setQuery] = useState("");

  const rows = EXECUTIONS.filter((e) =>
    `${e.id} ${e.workflow}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
          Recent Executions
        </h2>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search executions..."
              className="h-9 w-56 rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
            />
          </div>
          <Link
            href="/dashboard/executions"
            className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted font-body"
          >
            View All
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-sm font-body">
          <thead>
            <tr className="border-b border-border text-left text-[0.7rem] uppercase tracking-wide text-muted-foreground">
              <th className="w-8 pb-3"></th>
              <th className="pb-3 font-medium">ID</th>
              <th className="pb-3 font-medium">Workflow</th>
              <th className="pb-3 font-medium">Status</th>
              <th className="pb-3 font-medium">Started At</th>
              <th className="pb-3 font-medium">Duration</th>
              <th className="pb-3 font-medium">Executions</th>
              <th className="pb-3 font-medium">Success Rate</th>
              <th className="pb-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr
                key={e.id}
                className="border-b border-border/60 last:border-0 hover:bg-muted/40"
              >
                <td className="py-3.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-border accent-foreground"
                  />
                </td>
                <td className="py-3.5 text-muted-foreground">{e.id}</td>
                <td className="py-3.5 font-medium text-foreground">
                  {e.workflow}
                </td>
                <td className="py-3.5">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[e.status]}`}
                  >
                    {e.status}
                  </span>
                </td>
                <td className="py-3.5 text-muted-foreground">{e.startedAt}</td>
                <td className="py-3.5 text-muted-foreground">{e.duration}</td>
                <td className="py-3.5 text-muted-foreground">{e.executions}</td>
                <td
                  className={`py-3.5 font-medium ${
                    e.successRate === null
                      ? "text-muted-foreground"
                      : e.status === "Failed"
                        ? "text-red-500"
                        : "text-emerald-600"
                  }`}
                >
                  {e.successRate ?? "–"}
                </td>
                <td className="py-3.5 text-right">
                  <button className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="py-8 text-center text-muted-foreground"
                >
                  {EXECUTIONS.length === 0
                    ? "No executions yet — run a workflow to see it here."
                    : "No executions match your search."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
