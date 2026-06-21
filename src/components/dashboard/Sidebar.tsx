"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Workflow,
  Play,
  LayoutTemplate,
  Activity,
  Users,
  CreditCard,
  Boxes,
  Settings,
  HelpCircle,
  ScrollText,
  ChevronsUpDown,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Item = { label: string; href: string; icon: LucideIcon };

const MAIN: Item[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Workflows", href: "/dashboard/workflows", icon: Workflow },
  { label: "Executions", href: "/dashboard/executions", icon: Play },
  { label: "Templates", href: "/dashboard/templates", icon: LayoutTemplate },
  { label: "Monitoring", href: "/dashboard/monitoring", icon: Activity },
];

const MANAGE: Item[] = [
  { label: "Team & Members", href: "/dashboard/team", icon: Users },
  { label: "Billing & Subscription", href: "/dashboard/billing", icon: CreditCard },
  { label: "Integrations", href: "/dashboard/integrations", icon: Boxes },
];

const SETTINGS: Item[] = [
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
  { label: "Help Center", href: "/dashboard/help", icon: HelpCircle },
  { label: "System Logs", href: "/dashboard/logs", icon: ScrollText },
];

function NavGroup({
  title,
  items,
  pathname,
}: {
  title?: string;
  items: Item[];
  pathname: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      {title && (
        <p className="px-3 pb-1 pt-4 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70 font-body">
          {title}
        </p>
      )}
      {items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors font-body ${
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </Link>
        );
      })}
    </div>
  );
}

export default function Sidebar({ email }: { email: string | null }) {
  const pathname = usePathname();
  const name = email ? email.split("@")[0] : "User";

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col border-r border-border bg-background px-4 py-5">
      <div className="flex items-center gap-2 px-2">
        <span className="inline-flex items-center text-xl font-extrabold uppercase tracking-[0.02em] text-foreground select-none font-tech">
          <span className="relative mr-[0.02em] inline-flex">
            V
            <span
              aria-hidden="true"
              className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.13em] border-t-[0.22em] border-x-transparent border-t-accent"
            />
          </span>
          elocity
        </span>
      </div>

      <button className="mt-5 flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60">
        <span className="flex flex-col">
          <span className="text-[0.65rem] uppercase tracking-wider text-muted-foreground font-body">
            Workspace
          </span>
          <span className="text-sm font-medium text-foreground font-body">
            Spark Pixel Team
          </span>
        </span>
        <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
      </button>

      <nav className="mt-2 flex-1 overflow-y-auto">
        <NavGroup title="Main Menu" items={MAIN} pathname={pathname} />
        <NavGroup title="Manage" items={MANAGE} pathname={pathname} />
        <NavGroup title="Settings" items={SETTINGS} pathname={pathname} />
      </nav>

      <button className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold uppercase text-foreground font-body">
          {name.slice(0, 2)}
        </span>
        <span className="flex flex-1 flex-col">
          <span className="text-sm font-medium capitalize text-foreground font-body">
            {name}
          </span>
          <span className="text-xs text-muted-foreground font-body">Owner</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
      </button>
    </aside>
  );
}
