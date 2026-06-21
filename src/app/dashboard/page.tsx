"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { getSupabase } from "@/lib/supabase";

export default function DashboardPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      router.replace("/login");
      return;
    }

    // INITIAL_SESSION fires once after the client has parsed any auth tokens
    // in the URL (i.e. after returning from a magic link).
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session)) {
        router.replace("/login");
        return;
      }
      if (session) {
        setEmail(session.user.email ?? null);
        setLoading(false);
      }
    });

    return () => sub.subscription.unsubscribe();
  }, [router]);

  async function handleSignOut() {
    const supabase = getSupabase();
    await supabase?.auth.signOut();
    router.replace("/login");
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <span className="text-sm text-muted-foreground font-body">Loading…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-border px-6 py-5 md:px-10">
        <span className="inline-flex items-center text-lg font-extrabold uppercase tracking-[0.02em] text-foreground select-none font-tech">
          <span className="relative mr-[0.02em] inline-flex">
            V
            <span
              aria-hidden="true"
              className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.12em] border-t-[0.22em] border-x-transparent border-t-accent"
            />
          </span>
          elocity
        </span>
        <button
          onClick={handleSignOut}
          className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted font-body"
        >
          Sign out
        </button>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-5xl px-6 py-16 md:px-10">
        <h1 className="font-tech text-3xl md:text-4xl font-normal tracking-tight text-foreground">
          Welcome back
        </h1>
        <p className="mt-2 text-sm text-muted-foreground font-body">
          Signed in as {email}
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {["Your workflows", "Connected tools", "Recent runs"].map((title) => (
            <div
              key={title}
              className="rounded-2xl border border-border bg-card p-6"
            >
              <h2 className="text-base font-semibold text-foreground font-body">
                {title}
              </h2>
              <p className="mt-2 text-sm text-muted-foreground font-body">
                Nothing here yet — start building your first automation.
              </p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
