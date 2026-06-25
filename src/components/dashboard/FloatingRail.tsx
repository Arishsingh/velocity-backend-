"use client";

import { Fragment } from "react";
import Link from "next/link";
import {
  Maximize,
  Globe,
  LayoutGrid,
  Share2,
  Play,
  LayoutTemplate,
  Activity,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import NotificationBell from "./NotificationBell";

type RailItem = {
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
};

function toggleFullscreen() {
  if (typeof document === "undefined") return;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.();
}

export default function FloatingRail() {
  const items: RailItem[] = [
    { label: "Dashboard", icon: LayoutGrid, href: "/dashboard" },
    { label: "Fullscreen", icon: Maximize, onClick: toggleFullscreen },
    { label: "Workflows", icon: Share2, href: "/dashboard/workflows" },
    { label: "Executions", icon: Play, href: "/dashboard/executions" },
    { label: "Templates", icon: LayoutTemplate, href: "/dashboard/templates" },
    { label: "Monitoring", icon: Activity, href: "/dashboard/monitoring" },
    { label: "AI Assistant", icon: Sparkles, href: "/dashboard/ai-assistant" },
    { label: "Integrations", icon: Globe, href: "/dashboard/integrations" },
  ];

  return (
    <div className="pointer-events-none fixed left-4 top-1/2 z-30 hidden -translate-y-1/2 md:block">
      <div className="pointer-events-auto flex flex-col items-center gap-1 rounded-full border border-neutral-200 bg-white p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.06)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {items.map(({ label, icon: Icon, href, onClick }) => {
          const inner = (
            <span className="relative grid h-10 w-10 place-items-center rounded-full text-neutral-600 transition-colors transition-transform hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.94] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100">
              <Icon className="h-[18px] w-[18px]" />
            </span>
          );
          const node = href ? (
            <Link key={label} href={href} title={label} aria-label={label}>
              {inner}
            </Link>
          ) : (
            <button key={label} onClick={onClick} title={label} aria-label={label}>
              {inner}
            </button>
          );
          // Place the notification bell directly below Fullscreen.
          return label === "Fullscreen" ? (
            <Fragment key={label}>
              {node}
              <NotificationBell />
            </Fragment>
          ) : (
            node
          );
        })}
      </div>
    </div>
  );
}
