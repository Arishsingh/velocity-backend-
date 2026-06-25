"use client";

import Link from "next/link";
import { Maximize, Bell, MessageCircle, Crosshair, Globe } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type RailItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  badge?: number;
  onClick?: () => void;
};

function toggleFullscreen() {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.();
}

export default function FloatingRail() {
  const items: RailItem[] = [
    { label: "Fullscreen", icon: Maximize, onClick: toggleFullscreen },
    { label: "Alerts", icon: Bell, href: "/dashboard/monitoring", badge: 2 },
    { label: "AI Assistant", icon: MessageCircle, href: "/dashboard/ai-assistant" },
    { label: "Monitoring", icon: Crosshair, href: "/dashboard/monitoring" },
    { label: "Integrations", icon: Globe, href: "/dashboard/integrations" },
  ];

  return (
    <div className="pointer-events-none fixed left-4 top-1/2 z-30 hidden -translate-y-1/2 md:block">
      <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-full border border-neutral-200 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.06)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {items.map(({ label, icon: Icon, href, badge, onClick }) => {
          const inner = (
            <span className="relative grid h-10 w-10 place-items-center rounded-full text-neutral-600 transition-colors transition-transform hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.94] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100">
              <Icon className="h-[18px] w-[18px]" />
              {badge ? (
                <span className="absolute -right-0 -top-0 grid h-4 w-4 place-items-center rounded-full bg-neutral-900 text-[0.6rem] font-semibold text-white dark:bg-neutral-100 dark:text-neutral-900">
                  {badge}
                </span>
              ) : null}
            </span>
          );
          return href ? (
            <Link key={label} href={href} title={label} aria-label={label}>
              {inner}
            </Link>
          ) : (
            <button key={label} onClick={onClick} title={label} aria-label={label}>
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
