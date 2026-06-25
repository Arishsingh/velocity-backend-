"use client";

import { useState } from "react";
import { Calendar, Layers, ChevronDown } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { STATS } from "@/lib/dashboardData";
import StatCard from "@/components/dashboard/StatCard";
import ExecutionTrendChart from "@/components/dashboard/ExecutionTrendChart";
import WorkflowStatus from "@/components/dashboard/WorkflowStatus";
import RecentExecutions from "@/components/dashboard/RecentExecutions";
import ExecutionVolume from "@/components/dashboard/ExecutionVolume";
import WeeklySummary from "@/components/dashboard/WeeklySummary";

const RANGES = ["Last 7 days", "Last 30 days", "Last 90 days"];
const WORKFLOWS = ["All Workflows", "Onboarding Flow", "Invoice Processing", "Data Sync"];

function Dropdown({
  icon: Icon,
  options,
  value,
  onChange,
}: {
  icon: LucideIcon;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-[0.98] dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 font-body"
      >
        <Icon className="h-4 w-4 text-neutral-400" />
        {value}
        <ChevronDown className="h-4 w-4 text-neutral-400" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900">
            {options.map((o) => (
              <button
                key={o}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
                className={`flex w-full rounded-lg px-3 py-1.5 text-left text-sm transition-colors font-body ${
                  o === value
                    ? "bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
                    : "text-neutral-500 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function DashboardOverview() {
  const [range, setRange] = useState(RANGES[1]);
  const [workflow, setWorkflow] = useState(WORKFLOWS[0]);

  return (
    <div className="mx-auto max-w-[1400px] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100 font-body">
          Overview
        </h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <Dropdown icon={Calendar} options={RANGES} value={range} onChange={setRange} />
          <Dropdown icon={Layers} options={WORKFLOWS} value={workflow} onChange={setWorkflow} />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ExecutionTrendChart />
        </div>
        <WorkflowStatus />
      </div>

      <div className="mt-4 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <RecentExecutions />
        </div>
        <div className="lg:col-span-3">
          <ExecutionVolume />
        </div>
        <div className="lg:col-span-4">
          <WeeklySummary />
        </div>
      </div>
    </div>
  );
}
