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

export const STATS = [
  {
    label: "Total Executions",
    value: "18,732",
    change: "24.8%",
    direction: "up" as const,
    spark: [4, 6, 5, 8, 6, 9, 7, 11, 9, 14],
  },
  {
    label: "Successful Executions",
    value: "17,120",
    change: "18.6%",
    direction: "up" as const,
    spark: [5, 4, 7, 6, 9, 8, 10, 9, 12, 13],
  },
  {
    label: "Failed Executions",
    value: "1,612",
    change: "8.4%",
    direction: "down" as const,
    spark: [9, 8, 7, 8, 6, 7, 5, 6, 4, 5],
  },
  {
    label: "Success Rate",
    value: "91.4%",
    change: "6.2%",
    direction: "up" as const,
    spark: [6, 7, 6, 8, 7, 9, 8, 10, 9, 12],
  },
];

function seededTrend(): TrendPoint[] {
  const start = new Date("2025-05-06");
  const points: TrendPoint[] = [];
  for (let i = 0; i < 28; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const base = 250 + Math.round(Math.abs(Math.sin(i * 1.3)) * 650);
    const failed = Math.round(base * (0.04 + Math.abs(Math.cos(i)) * 0.05));
    const skipped = Math.round(base * 0.02);
    points.push({
      date: d.toLocaleDateString("en-US", { day: "numeric", month: "short" }),
      successful: base,
      failed,
      skipped,
    });
  }
  return points;
}

export const TREND: TrendPoint[] = seededTrend();

export const REVENUE: number[] = [
  2300, 3200, 2800, 4100, 2600, 3000, 2400, 4000, 2900, 3300, 2700, 4050, 3100,
  2500, 3600, 2900, 3400, 2600, 2800, 2300,
];

export const TOTAL_REVENUE = "$24,490";

export const EXECUTIONS: Execution[] = [
  {
    id: "#12548",
    workflow: "Gmail to Slack Notifier",
    status: "Success",
    startedAt: "4 Jun 2025, 10:24 AM",
    duration: "12s",
    executions: 124,
    successRate: "100%",
  },
  {
    id: "#12547",
    workflow: "Daily Sales Report",
    status: "Success",
    startedAt: "4 Jun 2025, 09:15 AM",
    duration: "18s",
    executions: 96,
    successRate: "98.9%",
  },
  {
    id: "#12546",
    workflow: "Invoice Automation",
    status: "Failed",
    startedAt: "4 Jun 2025, 08:45 AM",
    duration: "22s",
    executions: 32,
    successRate: "72.5%",
  },
  {
    id: "#12545",
    workflow: "Leads to Google Sheets",
    status: "Success",
    startedAt: "4 Jun 2025, 08:30 AM",
    duration: "15s",
    executions: 210,
    successRate: "100%",
  },
  {
    id: "#12544",
    workflow: "Twitter Mention Tracker",
    status: "Skipped",
    startedAt: "4 Jun 2025, 08:10 AM",
    duration: "8s",
    executions: 64,
    successRate: null,
  },
];
