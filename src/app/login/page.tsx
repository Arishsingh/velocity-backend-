"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { ArrowLeft } from "lucide-react";

import { getSupabase } from "@/lib/supabase";
import { getAnthropicKey, setAnthropicKey } from "@/lib/aiKey";

type Status = "idle" | "loading" | "sent" | "error";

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
  const [showSplash, setShowSplash] = useState(true);
  const [typed, setTyped] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  // Prefill the BYOK field from this browser's saved key.
  useEffect(() => {
    setApiKey(getAnthropicKey() ?? "");
  }, []);

  // The key lives only in localStorage — persist it whichever way they sign in.
  function saveApiKey() {
    setAnthropicKey(apiKey);
  }

  async function signInWithGoogle() {
    const supabase = getSupabase();
    if (!supabase) {
      setStatus("error");
      setMessage(
        "Auth isn't configured yet. Add your Supabase keys to .env.local.",
      );
      return;
    }
    saveApiKey();
    setStatus("loading");
    setMessage("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) {
      setStatus("error");
      setMessage(error.message);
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

              <div className="mt-8 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  disabled={status === "loading"}
                  className="inline-flex h-12 items-center justify-center gap-2.5 rounded-full border border-border bg-card text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 font-body"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4.5 w-4.5">
                    <path
                      fill="#4285F4"
                      d="M23.52 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.28a7.21 7.21 0 0 1 0-4.56V6.61H1.27a12 12 0 0 0 0 10.78l4.01-3.11Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.98 11.98 0 0 0 1.27 6.61l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77Z"
                    />
                  </svg>
                  Continue with Google
                </button>

                <div className="mt-3 flex flex-col gap-1.5 text-left">
                  <label
                    htmlFor="anthropic-key"
                    className="text-xs font-medium text-muted-foreground font-body"
                  >
                    Your Anthropic API key{" "}
                    <span className="font-normal">(optional)</span>
                  </label>
                  <input
                    id="anthropic-key"
                    type="password"
                    placeholder="sk-ant-…"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    onBlur={saveApiKey}
                    autoComplete="off"
                    data-1p-ignore
                    data-lpignore="true"
                    className="h-11 rounded-full border border-border bg-card px-5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring font-body"
                  />
                  {apiKey.trim() !== "" && !apiKey.trim().startsWith("sk-ant-") && (
                    <p className="px-1 text-[11px] leading-relaxed text-red-500 font-body">
                      That doesn&apos;t look like an Anthropic key — it should
                      start with sk-ant-.
                    </p>
                  )}
                  <p className="px-1 text-[11px] leading-relaxed text-muted-foreground font-body">
                    Bring your own key and every AI response comes from Claude —
                    no limits from us. Without one you get 2 free workflow
                    generations on the built-in AI. The key is stored only in
                    this browser, sent encrypted per request, and never saved on
                    our servers.
                  </p>
                </div>
              </div>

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
