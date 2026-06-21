"use client";

import { motion } from "motion/react";

import DashboardPreview from "@/components/DashboardPreview";

const EASE = [0.23, 1, 0.32, 1] as const;

export default function Hero() {
  return (
    <section className="relative flex-1 min-h-0 overflow-hidden">
      {/* Background image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/vvv.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-contain scale-110 z-0"
        draggable={false}
      />

      {/* Bottom fade — smooth blend into the next section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-48 md:h-64 bg-gradient-to-b from-transparent to-background"
      />

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center w-full px-6 pt-16 md:pt-20">
        {/* Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: EASE }}
          className="text-center font-tech font-semibold text-4xl md:text-5xl lg:text-[2.5rem] leading-[1.05] tracking-tight text-foreground"
        >
          <span className="relative mr-[0.02em] inline-flex">
            V
            <span
              aria-hidden="true"
              className="absolute top-[0.16em] left-1/2 h-0 w-0 -translate-x-1/2 border-x-[0.14em] border-t-[0.24em] border-x-transparent border-t-white"
            />
          </span>
          elocity
          <br />
          Builds Automations at the Speed of Thought
        </motion.h1>

        {/* Badge */}

        {/* Subheadline */}
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2, ease: EASE }}
          className="mt-6 text-center text-balance text-sm md:text-base text-black max-w-[880px] leading-relaxed font-body"
        >
          Describe your automation in plain English and Velocity generates
          complete n8n workflows, connects services automatically, and helps you
          resolve errors before they slow you down.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="mt-8 inline-flex items-center gap-3 rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-foreground shadow-[0_2px_12px_rgba(0,0,0,0.06)] font-body"
        >
          <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4 text-[#EA4B71]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M5 12h3M12 12h2M18 8.5l-2 1.7M18 15.5l-2-1.7" />
              <circle
                cx="3.5"
                cy="12"
                r="1.6"
                fill="currentColor"
                stroke="none"
              />
              <circle
                cx="10"
                cy="12"
                r="1.6"
                fill="currentColor"
                stroke="none"
              />
              <circle
                cx="20"
                cy="7.5"
                r="1.6"
                fill="currentColor"
                stroke="none"
              />
              <circle
                cx="20"
                cy="16.5"
                r="1.6"
                fill="currentColor"
                stroke="none"
              />
            </svg>
            n8n
          </span>
          <span aria-hidden="true" className="h-3.5 w-px bg-border" />
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="text-sm leading-none text-orange-500"
            >
              ✳
            </span>
            Claude
          </span>
        </motion.div>

        {/* Dashboard preview */}
        <DashboardPreview />
      </div>
    </section>
  );
}
