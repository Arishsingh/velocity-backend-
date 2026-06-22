"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { getSupabase } from "@/lib/supabase";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";

const LABELS: Record<string, string> = {
  "/dashboard": "Overview",
  "/dashboard/workflows": "Workflows",
  "/dashboard/executions": "Executions",
  "/dashboard/connections": "Connections",
  "/dashboard/templates": "Templates",
  "/dashboard/monitoring": "Monitoring",
  "/dashboard/deployments": "Deployments",
  "/dashboard/ai-assistant": "AI Assistant",
  "/dashboard/team": "Team & Members",
  "/dashboard/billing": "Billing & Subscription",
  "/dashboard/integrations": "Integrations",
  "/dashboard/settings": "Settings",
  "/dashboard/help": "Help Center",
  "/dashboard/logs": "System Logs",
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      router.replace("/login");
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) {
        router.replace("/login");
        return;
      }
      if (session) {
        setEmail(session.user.email ?? null);
        setReady(true);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [router]);

  async function handleSignOut() {
    const supabase = getSupabase();
    await supabase?.auth.signOut();
    router.replace("/login");
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <span className="text-sm text-muted-foreground font-body">Loading…</span>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar email={email} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar
          email={email}
          onSignOut={handleSignOut}
          breadcrumb={LABELS[pathname] ?? "Overview"}
        />
        <main className="flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
