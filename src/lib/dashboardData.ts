export type TrendPoint = {
  date: string;
  successful: number;
  failed: number;
  skipped: number;
};

export type Execution = {
  id: string;
  workflow: string;
  status: "Success" | "Failed" | "Skipped";
  startedAt: string;
  duration: string;
  executions: number;
  successRate: string | null;
};

// No execution backend is wired up yet, so the dashboard shows honest empty
// states instead of fabricated numbers. Populate these from a real data source
// when one exists.
export const STATS = [
  {
    label: "Total Executions",
    value: "0",
    change: "",
    direction: "up" as const,
    spark: [] as number[],
  },
  {
    label: "Successful Executions",
    value: "0",
    change: "",
    direction: "up" as const,
    spark: [] as number[],
  },
  {
    label: "Failed Executions",
    value: "0",
    change: "",
    direction: "down" as const,
    spark: [] as number[],
  },
  {
    label: "Success Rate",
    value: "—",
    change: "",
    direction: "up" as const,
    spark: [] as number[],
  },
];

export const TREND: TrendPoint[] = [];

export const REVENUE: number[] = [];

export const TOTAL_REVENUE = "$0";

export const EXECUTIONS: Execution[] = [];
