"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Sparkles, ArrowRight } from "lucide-react";

const EASE = [0.23, 1, 0.32, 1] as const;

export default function Features() {
  return (
    <section className="relative w-full bg-background px-6 py-24 md:py-32">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, ease: EASE }}
          className="flex flex-col items-center text-center"
        >
          <span className="inline-flex items-center rounded-full bg-muted px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground font-body">
            Innovation
          </span>
          <h2 className="mt-5 font-body text-3xl md:text-4xl font-normal tracking-tight text-foreground">
            Why teams choose Velocity
          </h2>
          <p className="mt-3 max-w-md text-balance text-sm md:text-base text-muted-foreground font-body">
            Exceptional automation and unmatched reliability that set the
            standard for modern teams.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6, delay: 0.1, ease: EASE }}
          className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3 md:grid-rows-2 md:h-[600px]"
        >
          <div className="flex flex-col rounded-3xl border border-border bg-card p-6 md:row-span-2">
            <div className="min-h-[200px] flex-1 overflow-hidden rounded-2xl bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/next.webp"
                alt="Automation workflow"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
                draggable={false}
              />
            </div>
            <h3 className="mt-6 text-2xl font-normal leading-tight tracking-tight text-foreground font-body">
              Built by automation experts to deliver reliable, timeless
              workflows.
            </h3>
            <Link
              href="/login"
              className="mt-6 inline-flex w-fit items-center gap-3 rounded-full bg-primary py-3 pl-5 pr-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
            >
              Explore workflows
              <span className="grid h-7 w-7 place-items-center rounded-full bg-background/20">
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          </div>

          <div className="flex flex-col overflow-hidden rounded-3xl border border-border bg-card">
            <div className="min-h-[140px] flex-1 overflow-hidden bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/meoww.jpg"
                alt="Trusted by automation teams"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
                draggable={false}
              />
            </div>
            <p className="p-6 text-lg font-medium leading-snug text-muted-foreground font-body">
              <span className="text-foreground">Trusted by</span> automation
              teams worldwide.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-border bg-card p-6">
            <Sparkles className="h-9 w-9 self-end text-foreground" />
            <div className="mt-4">
              <p className="text-5xl font-bold tracking-tight text-foreground font-body">
                50%
              </p>
              <p className="mt-2 text-xs text-muted-foreground font-body">
                Less time spent on busywork.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 overflow-hidden rounded-3xl border border-border bg-card md:col-span-2">
            <p className="flex-1 p-6 text-lg font-medium leading-snug text-muted-foreground font-body">
              <span className="text-foreground">Elevates your team&apos;s
              output</span> and transforms manual work into autonomous flows.
            </p>
            <div className="h-full min-h-[160px] w-2/5 shrink-0 self-stretch overflow-hidden bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/kk.jpg"
                alt="Autonomous workflows"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
                draggable={false}
              />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
