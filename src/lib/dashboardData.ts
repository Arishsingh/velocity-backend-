export type TrendPoint = {
  date: string;
  successful: number;
  failed: number;
  skipped: number;
};

export type Execution = {
  id: string;
  workflow: string;
  status: "Successful" | "Failed" | "Skipped";
  startedAt: string;
  duration: string;
};

export type StatCardData = {
  label: string;
  value: string;
  change: string;
  direction: "up" | "down";
  icon: "play" | "check" | "x" | "trend";
};

export type WorkflowSegment = {
  label: "Successful" | "Failed" | "Skipped";
  value: number;
  pct: number;
};

export type WeeklyPoint = {
  date: string;
  successful: number;
  failed: number;
};

// Mock data shaped to the Overview design. Replace with a real execution
// backend when one exists — every consumer reads from this module.
export const STATS: StatCardData[] = [
  { label: "Total Executions", value: "2,486", change: "18.6%", direction: "up", icon: "play" },
  { label: "Successful Executions", value: "2,214", change: "21.2%", direction: "up", icon: "check" },
  { label: "Failed Executions", value: "68", change: "9.3%", direction: "down", icon: "x" },
  { label: "Success Rate", value: "89.1%", change: "2.1 pp", direction: "up", icon: "trend" },
];

export const TOTAL_EXECUTIONS = "2,486";

// Daily execution trend (the chart's headline range).
export const TREND: TrendPoint[] = [
  { date: "Apr 27", successful: 600, failed: 30, skipped: 22 },
  { date: "Apr 28", successful: 700, failed: 28, skipped: 20 },
  { date: "Apr 29", successful: 645, failed: 42, skipped: 26 },
  { date: "Apr 30", successful: 880, failed: 30, skipped: 24 },
  { date: "May 1", successful: 812, failed: 24, skipped: 18 },
  { date: "May 2", successful: 720, failed: 35, skipped: 21 },
  { date: "May 3", successful: 742, failed: 28, skipped: 19 },
];

export const WORKFLOW_STATUS = {
  runningNow: 12,
  segments: [
    { label: "Successful", value: 1688, pct: 68 },
    { label: "Failed", value: 546, pct: 22 },
    { label: "Skipped", value: 252, pct: 10 },
  ] as WorkflowSegment[],
};

// Total executions per day (Execution Volume bar chart).
export const VOLUME: { date: string; value: number }[] = [
  { date: "Apr 27", value: 700 },
  { date: "Apr 28", value: 640 },
  { date: "Apr 29", value: 650 },
  { date: "Apr 30", value: 880 },
  { date: "May 1", value: 780 },
  { date: "May 2", value: 790 },
  { date: "May 3", value: 705 },
];

export const WEEKLY: WeeklyPoint[] = [
  { date: "Apr 27", successful: 380, failed: 60 },
  { date: "Apr 28", successful: 430, failed: 58 },
  { date: "Apr 29", successful: 540, failed: 62 },
  { date: "Apr 30", successful: 720, failed: 55 },
  { date: "May 1", successful: 700, failed: 60 },
  { date: "May 2", successful: 820, failed: 57 },
  { date: "May 3", successful: 900, failed: 59 },
];

export const EXECUTIONS: Execution[] = [
  { id: "#2,486", workflow: "Onboarding Flow", status: "Successful", startedAt: "May 3, 2026 4:21 PM", duration: "00:01:24" },
  { id: "#2,485", workflow: "Invoice Processing", status: "Failed", startedAt: "May 3, 2026 4:18 PM", duration: "00:00:43" },
  { id: "#2,484", workflow: "Data Sync", status: "Successful", startedAt: "May 3, 2026 4:15 PM", duration: "00:02:11" },
  { id: "#2,483", workflow: "Report Generation", status: "Skipped", startedAt: "May 3, 2026 4:12 PM", duration: "00:00:00" },
  { id: "#2,482", workflow: "User Notifications", status: "Successful", startedAt: "May 3, 2026 4:10 PM", duration: "00:00:38" },
];
