import { ArrowUpRight, ArrowDownRight } from "lucide-react";

export default function StatCard({
  label,
  value,
  change,
  direction,
  spark,
}: {
  label: string;
  value: string;
  change: string;
  direction: "up" | "down";
  spark: number[];
}) {
  const max = spark.length ? Math.max(...spark) : 0;
  const up = direction === "up";

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground font-body">
        {label}
      </p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold tracking-tight text-foreground font-body">
          {value}
        </p>
        {spark.length > 0 && (
          <div className="flex h-10 items-end gap-[3px]">
            {spark.map((v, i) => (
              <span
                key={i}
                className="w-1 rounded-sm bg-foreground/70"
                style={{ height: `${max ? (v / max) * 100 : 0}%` }}
              />
            ))}
          </div>
        )}
      </div>
      {change ? (
        <p
          className={`mt-3 flex items-center gap-1 text-xs font-medium font-body ${
            up ? "text-emerald-600" : "text-red-500"
          }`}
        >
          {up ? (
            <ArrowUpRight className="h-3.5 w-3.5" />
          ) : (
            <ArrowDownRight className="h-3.5 w-3.5" />
          )}
          {change}
          <span className="text-muted-foreground">vs last 30 days</span>
        </p>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground font-body">
          No data yet
        </p>
      )}
    </div>
  );
}
