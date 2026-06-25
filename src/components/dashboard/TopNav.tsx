"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Maximize } from "lucide-react";

import ThemeToggle from "@/components/ThemeToggle";
import NotificationBell from "./NotificationBell";
import ProfileMenu from "./ProfileMenu";

function toggleFullscreen() {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.();
}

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
  const now = useNow();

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

      {/* Clock + avatar */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="hidden items-center gap-2 text-sm text-neutral-500 dark:text-neutral-400 lg:flex font-body">
          <Clock className="h-4 w-4 text-neutral-400" />
          {now ? formatNow(now) : ""}
        </span>
        <button
          onClick={toggleFullscreen}
          title="Fullscreen"
          aria-label="Fullscreen"
          className="grid h-9 w-9 place-items-center rounded-full text-neutral-600 transition-colors transition-transform hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.97] dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <Maximize className="h-[18px] w-[18px]" />
        </button>
        <NotificationBell variant="bar" />
        <ThemeToggle />
        <ProfileMenu email={email} onSignOut={onSignOut} />
      </div>
    </header>
  );
}
