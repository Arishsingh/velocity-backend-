"use client";

import Link from "next/link";
import { Search, Bell, HelpCircle, LogOut } from "lucide-react";

import ThemeToggle from "@/components/ThemeToggle";

export default function Topbar({
  email,
  onSignOut,
  breadcrumb = "Overview",
}: {
  email: string | null;
  onSignOut: () => void;
  breadcrumb?: string;
}) {
  const initials = (email ? email.slice(0, 2) : "VU").toUpperCase();

  return (
    <header className="flex items-center justify-between gap-4 border-b border-border bg-background px-6 py-4">
      <div className="flex items-center gap-2 text-sm font-body">
        <span className="text-muted-foreground">Dashboard</span>
        <span className="text-muted-foreground/50">/</span>
        <span className="font-medium text-foreground">{breadcrumb}</span>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            placeholder="Search anything..."
            className="h-9 w-72 rounded-lg border border-border bg-card pl-9 pr-12 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 text-[0.65rem] text-muted-foreground font-body">
            ⌘K
          </kbd>
        </div>

        <ThemeToggle />
        <Link
          href="/dashboard/monitoring"
          title="Monitoring & alerts"
          className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="h-[18px] w-[18px]" />
        </Link>
        <Link
          href="/dashboard/help"
          title="Help"
          className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <HelpCircle className="h-[18px] w-[18px]" />
        </Link>
        <button
          onClick={onSignOut}
          title="Sign out"
          className="grid h-9 w-9 place-items-center rounded-full bg-foreground text-xs font-semibold text-background transition-opacity hover:opacity-80 dark:bg-muted dark:text-foreground"
        >
          {initials}
        </button>
        <button
          onClick={onSignOut}
          className="hidden items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex font-body"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
