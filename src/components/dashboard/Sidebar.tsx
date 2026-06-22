"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Workflow,
  Play,
  LayoutTemplate,
  Activity,
  Rocket,
  Plug,
  Users,
  CreditCard,
  Boxes,
  Settings,
  HelpCircle,
  ScrollText,
  ChevronsUpDown,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Item = { label: string; href: string; icon: LucideIcon };

const MAIN: Item[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Workflows", href: "/dashboard/workflows", icon: Workflow },
  { label: "Executions", href: "/dashboard/executions", icon: Play },
  { label: "Templates", href: "/dashboard/templates", icon: LayoutTemplate },
  { label: "Monitoring", href: "/dashboard/monitoring", icon: Activity },
  { label: "Deployments", href: "/dashboard/deployments", icon: Rocket },
];

const MANAGE: Item[] = [
  { label: "Connections", href: "/dashboard/connections", icon: Plug },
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
  collapsed,
}: {
  title?: string;
  items: Item[];
  pathname: string;
  collapsed: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      {title && !collapsed && (
        <p className="px-3 pb-1 pt-4 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70 font-body">
          {title}
        </p>
      )}
      {collapsed && <div className="pt-3" />}
      {items.map(({ label, href, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            title={collapsed ? label : undefined}
            className={`flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors font-body ${
              collapsed ? "justify-center px-0" : "px-3"
            } ${
              active
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && label}
          </Link>
        );
      })}
    </div>
  );
}

export default function Sidebar({ email }: { email: string | null }) {
  const pathname = usePathname();
  const name = email ? email.split("@")[0] : "User";
  // Lazy init from localStorage. The sidebar only mounts client-side (the
  // dashboard layout gates it behind auth), so there is no SSR value to mismatch.
  const [collapsed, setCollapsed] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      localStorage.getItem("velocity_sidebar_collapsed") === "1",
  );

  function toggle() {
    setCollapsed((c) => {
      const next = !c;
      try {
        localStorage.setItem("velocity_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const VMark = (
    <span className="relative inline-flex">
      V
      <span
        aria-hidden="true"
        className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.13em] border-t-[0.22em] border-x-transparent border-t-accent"
      />
    </span>
  );

  return (
    <aside
      className={`flex h-screen shrink-0 flex-col border-r border-border bg-background py-5 transition-[width] duration-200 ${
        collapsed ? "w-[4.5rem] px-2" : "w-64 px-4"
      }`}
    >
      <div
        className={`flex items-center ${collapsed ? "justify-center" : "justify-between px-2"}`}
      >
        {!collapsed && (
          <span className="inline-flex items-center text-xl font-extrabold uppercase tracking-[0.02em] text-foreground select-none font-tech">
            <span className="mr-[0.02em] inline-flex">{VMark}</span>
            elocity
          </span>
        )}
        <button
          onClick={toggle}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" />
          )}
        </button>
      </div>

      {collapsed ? (
        <Link
          href="/dashboard/settings"
          title="Workspace settings"
          className="mt-5 grid h-10 w-10 mx-auto place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:bg-muted/60"
        >
          <Boxes className="h-[18px] w-[18px]" />
        </Link>
      ) : (
        <Link
          href="/dashboard/settings"
          className="mt-5 flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
        >
          <span className="flex flex-col">
            <span className="text-[0.65rem] uppercase tracking-wider text-muted-foreground font-body">
              Workspace
            </span>
            <span className="text-sm font-medium text-foreground font-body">
              My Workspace
            </span>
          </span>
          <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />
        </Link>
      )}

      <nav className="mt-2 flex-1 overflow-y-auto overflow-x-hidden">
        <NavGroup title="Main Menu" items={MAIN} pathname={pathname} collapsed={collapsed} />
        <NavGroup title="Manage" items={MANAGE} pathname={pathname} collapsed={collapsed} />
        <NavGroup title="Settings" items={SETTINGS} pathname={pathname} collapsed={collapsed} />
      </nav>

      {collapsed ? (
        <Link
          href="/dashboard/settings"
          title={name}
          className="mt-2 grid h-10 w-10 mx-auto place-items-center rounded-full bg-muted text-xs font-semibold uppercase text-foreground transition-colors hover:bg-muted/60 font-body"
        >
          {name.slice(0, 2)}
        </Link>
      ) : (
        <Link
          href="/dashboard/settings"
          className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
        >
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
        </Link>
      )}
    </aside>
  );
}
