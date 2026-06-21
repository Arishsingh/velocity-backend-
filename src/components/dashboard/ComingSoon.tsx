import type { LucideIcon } from "lucide-react";

export default function ComingSoon({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <div className="px-6 py-6 md:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
        {title}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground font-body">
        {description}
      </p>
      <div className="mt-6 grid place-items-center rounded-2xl border border-dashed border-border py-24 text-center">
        <Icon className="h-10 w-10 text-muted-foreground/50" />
        <p className="mt-4 text-sm font-medium text-foreground font-body">
          {title} is coming soon
        </p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground font-body">
          This section is part of the Velocity roadmap.
        </p>
      </div>
    </div>
  );
}
