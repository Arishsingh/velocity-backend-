"use client";

import { motion } from "motion/react";
import {
  CornerDownRight,
  Sparkles,
  GitBranch,
  AlignLeft,
  Play,
} from "lucide-react";

const EASE = [0.23, 1, 0.32, 1] as const;

export default function Composer() {
  return (
    <section className="relative w-full bg-background px-6 pt-20 pb-24 md:pt-24 md:pb-32">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.6, ease: EASE }}
        className="mx-auto max-w-2xl"
      >
        {/* Toolbar */}
        <div className="relative">
          {/* Tooltip */}
          <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 rounded-full bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-[0_4px_16px_rgba(0,0,0,0.1)] font-body">
            Generate workflow
          </div>

          <div className="flex items-center justify-between gap-4 rounded-[2rem] border border-border bg-card p-2 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.18)]">
            {/* Left group */}
            <div className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5">
              <span className="pr-2 text-sm font-medium text-foreground font-body">
                Flow 01
              </span>
              {[CornerDownRight, Sparkles, GitBranch, AlignLeft].map(
                (Icon, i) => (
                  <button
                    key={i}
                    className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                )
              )}
            </div>

            {/* Right group */}
            <div className="flex items-center gap-2 pr-1">
              <span
                aria-hidden="true"
                className="h-9 w-9 rounded-full bg-gradient-to-b from-neutral-600 to-neutral-900 shadow-inner"
              />
              <button className="grid h-11 w-11 place-items-center rounded-full bg-gradient-to-b from-neutral-100 to-neutral-400 shadow-[0_4px_12px_rgba(0,0,0,0.2)]">
                <Play className="h-4 w-4 fill-neutral-800 text-neutral-800" />
              </button>
            </div>
          </div>
        </div>

        {/* Fading paragraph */}
        <div className="relative mt-10">
          <p className="text-xl md:text-2xl leading-relaxed tracking-tight text-foreground font-body [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
            <span className="rounded bg-muted px-1 text-foreground">
              Velocity
            </span>
            , the AI copilot for workflow automation, turns plain-English
            descriptions into complete, production-ready workflows. It connects
            your favorite tools, wires up integrations automatically, and helps
            you catch errors before they ship — so your team can focus on the
            work that moves the business forward, while routine busywork runs
            itself in the background, day and night.
          </p>
        </div>
      </motion.div>
    </section>
  );
}
