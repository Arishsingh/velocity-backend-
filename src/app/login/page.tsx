"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft } from "lucide-react";


type Status = "idle" | "loading" | "error";

const EASE = [0.23, 1, 0.32, 1] as const;
const FULL = "Velocity";

function TypedWordmark({
  typed,
  className,
}: {
  typed: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center font-extrabold uppercase tracking-[0.02em] text-foreground select-none font-tech ${className ?? ""}`}
    >
      {typed.length > 0 && (
        <span className="relative mr-[0.02em] inline-flex">
          {typed[0]}
          <span
            aria-hidden="true"
            className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.14em] border-t-[0.24em] border-x-transparent border-t-accent"
          />
        </span>
      )}
      {typed.slice(1)}
      <span className="ml-[0.04em] inline-block h-[1em] w-[2px] animate-pulse bg-foreground" />
    </span>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);
  const [typed, setTyped] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");

  // Already signed in (valid session cookie) — skip the form.
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((res) => {
        if (res.ok) router.replace("/dashboard");
      })
      .catch(() => {});
  }, [router]);

  function fail(msg: string) {
    setStatus("error");
    setMessage(msg);
  }

  // Email + password: signs in, or creates the account on first use.
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading") return;

    const email = emailInput.trim();
    if (!email || !email.includes("@")) return fail("Enter a valid email to continue.");
    if (password.length < 8) return fail("Password must be at least 8 characters.");

    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return fail(json.error ?? "Could not sign in.");
      router.push("/dashboard");
    } catch {
      fail("Network error. Please try again.");
    }
  }

  useEffect(() => {
    let i = 0;
    const typer = setInterval(() => {
      i += 1;
      setTyped(FULL.slice(0, i));
      if (i >= FULL.length) clearInterval(typer);
    }, 180);
    const done = setTimeout(() => setShowSplash(false), 3000);
    return () => {
      clearInterval(typer);
      clearTimeout(done);
    };
  }, []);

  return (
    <div className="force-light relative min-h-screen bg-background">
      <AnimatePresence>
        {showSplash && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="fixed inset-0 z-50 grid place-items-center bg-background"
          >
            <TypedWordmark typed={typed} className="text-4xl" />
          </motion.div>
        )}
      </AnimatePresence>

      {!showSplash && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, ease: EASE, delay: 0.45 }}
          className="grid min-h-screen grid-cols-1 gap-4 p-4 lg:grid-cols-2"
        >
          <Link
            href="/"
            className="absolute left-6 top-6 z-10 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground font-body"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>

          <div className="relative flex flex-col items-center justify-center px-6 py-16">
            <div className="w-full max-w-sm text-center">
              <h1 className="text-2xl font-medium tracking-tight text-foreground font-body">
                Welcome to Velocity
              </h1>

              <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3">
                <div className="flex flex-col gap-1.5 text-left">
                  <label
                    htmlFor="email"
                    className="text-xs font-medium text-muted-foreground font-body"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    autoComplete="email"
                    required
                    className="h-12 rounded-full border border-border bg-card px-5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
                  />
                </div>
                <div className="flex flex-col gap-1.5 text-left">
                  <label
                    htmlFor="password"
                    className="text-xs font-medium text-muted-foreground font-body"
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    minLength={8}
                    className="h-12 rounded-full border border-border bg-card px-5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
                  />
                </div>
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="mt-2 h-12 rounded-full bg-foreground px-6 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-60 font-body"
                >
                  {status === "loading" ? "Signing in…" : "Continue"}
                </button>
              </form>

              {message && (
                <p
                  className={`mt-4 text-sm font-body ${
                    status === "error"
                      ? "text-red-500"
                      : "text-muted-foreground"
                  }`}
                >
                  {message}
                </p>
              )}
            </div>

            <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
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
            </div>
          </div>

          <div className="relative hidden overflow-hidden rounded-3xl lg:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/A.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
          </div>
        </motion.div>
      )}
    </div>
  );
}
