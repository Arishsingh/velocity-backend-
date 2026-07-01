"use client";

import { useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";

export default function ProfileMenu({
  email,
  onSignOut,
}: {
  email: string | null;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const initial = (email?.[0] ?? "V").toUpperCase();

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Profile"
        aria-label="Profile"
        aria-expanded={open}
        className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-sky-300 to-white text-sm font-semibold text-neutral-800 ring-2 ring-white transition-transform active:scale-[0.97] dark:ring-neutral-900 font-body"
      >
        {initial}
      </button>

      {open ? (
        <div className="absolute right-0 top-12 z-40 w-64 overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_12px_40px_rgba(0,0,0,0.12)] dark:border-neutral-800 dark:bg-neutral-900 dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
          {/* Identity header */}
          <div className="flex items-center gap-3 border-b border-neutral-100 px-4 py-4 dark:border-neutral-800">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-300 to-white text-sm font-semibold text-neutral-800 font-body">
              {initial}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 font-body">
                My account
              </span>
              <span className="truncate text-xs text-neutral-500 dark:text-neutral-400 font-body">
                {email ?? "Not signed in"}
              </span>
            </span>
          </div>

          {/* Log out */}
          <div className="py-1">
            <button
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 font-body"
            >
              <LogOut className="h-4 w-4" />
              Log out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
