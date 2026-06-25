"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Share2,
  Play,
  LayoutTemplate,
  Activity,
  Sparkles,
  Clock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "./NotificationBell";

type NavItem = { label: string; href: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutGrid },
  { label: "Workflows", href: "/dashboard/workflows", icon: Share2 },
  { label: "Executions", href: "/dashboard/executions", icon: Play },
  { label: "Templates", href: "/dashboard/templates", icon: LayoutTemplate },
  { label: "Monitoring", href: "/dashboard/monitoring", icon: Activity },
  { label: "AI Assistant", href: "/dashboard/ai-assistant", icon: Sparkles },
];

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    const first = setTimeout(update, 0);
    const id = setInterval(update, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

function formatNow(d: Date) {
  const date = d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${date} — ${time}`;
}

export default function TopNav({
  email,
  onSignOut,
}: {
  email: string | null;
  onSignOut: () => void;
}) {
  const pathname = usePathname();
  const now = useNow();
  const initial = (email?.[0] ?? "V").toUpperCase();

  return (
    <header className="flex items-center gap-4 px-3 py-3 sm:px-5">
      {/* Brand */}
      <Link href="/dashboard" className="flex shrink-0 items-center gap-2 px-1">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
            <path d="M5 6l7 12 7-12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="hidden text-base font-bold uppercase tracking-[0.04em] text-neutral-900 dark:text-neutral-100 font-tech sm:inline">
          Velocity
        </span>
      </Link>

      {/* Nav pills */}
      <nav className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = pathname === href;
          if (active) {
            return (
              <Link
                key={href}
                href={href}
                className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-medium text-white transition-transform active:scale-[0.97] dark:bg-neutral-100 dark:text-neutral-900 font-body"
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          }
          return (
            <Link
              key={href}
              href={href}
              title={label}
              aria-label={label}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition-colors transition-transform hover:bg-neutral-100 active:scale-[0.97] dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800"
            >
              <Icon className="h-[18px] w-[18px]" />
            </Link>
          );
        })}
      </nav>

      {/* Clock + avatar */}
      <div className="flex shrink-0 items-center gap-2">
        <span className="hidden items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400 lg:flex font-body">
          <Clock className="h-4 w-4 text-neutral-400" />
          {now ? formatNow(now) : ""}
        </span>
        <NotificationBell variant="bar" />
        <ThemeToggle />
        <button
          onClick={onSignOut}
          title="Sign out"
          aria-label="Sign out"
          className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-sky-300 to-indigo-400 text-sm font-semibold text-white ring-2 ring-white transition-transform active:scale-[0.97] dark:ring-neutral-900 font-body"
        >
          {initial}
        </button>
      </div>
    </header>
  );
}
