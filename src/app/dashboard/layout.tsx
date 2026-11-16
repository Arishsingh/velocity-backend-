"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import TopNav from "@/components/dashboard/TopNav";
import FloatingRail from "@/components/dashboard/FloatingRail";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          router.replace("/login");
          return;
        }
        const json = await res.json();
        setEmail(json.user?.email ?? null);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) router.replace("/login");
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSignOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore — we redirect regardless
    }
    router.replace("/login");
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-neutral-200 dark:bg-black">
        <span className="text-sm text-neutral-500 dark:text-neutral-400 font-body">Loading…</span>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden bg-neutral-200 p-2 dark:bg-black sm:p-3">
      <FloatingRail />
      <div className="flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-[#f6f6f7] ring-1 ring-black/5 dark:bg-neutral-950 dark:ring-white/10">
        <TopNav email={email} onSignOut={handleSignOut} />
        <main className="flex-1 overflow-y-auto px-3 pb-6 sm:px-5 md:pl-20">
          {children}
        </main>
      </div>
    </div>
  );
}
