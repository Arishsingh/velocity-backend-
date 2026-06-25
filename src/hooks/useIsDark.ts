"use client";

import { useSyncExternalStore } from "react";

// Reads the active theme straight from the <html> class (set pre-paint by the
// inline script in the root layout). Mirrors ThemeToggle's approach so charts
// can pick theme-aware stroke/fill colors without setState-in-effect.
function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

const getSnapshot = () => document.documentElement.classList.contains("dark");
const getServerSnapshot = () => false;

export function useIsDark() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
