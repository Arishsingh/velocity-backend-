"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight } from "lucide-react";

const EASE = [0.23, 1, 0.32, 1] as const;

export default function IntroDesktop() {
  return (
    <section className="relative w-full bg-background px-6 pt-10 pb-24 md:pt-12 md:pb-32">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.6, ease: EASE }}
        className="mx-auto flex max-w-4xl flex-col items-center text-center"
      >
        {/* Label */}
        <span className="text-sm text-muted-foreground font-body">
          Introducing Velocity
        </span>

        {/* Heading */}
        <h2 className="mt-4 font-tech text-3xl sm:text-4xl md:text-5xl font-normal leading-[1.1] tracking-tight whitespace-nowrap">
          <span className="text-foreground">Describe Your Workflow</span>
          <br />
          <span className="text-muted-foreground">
            Generate Complete Automations
          </span>
          <br />
          <span className="text-muted-foreground">
            Deploy Without Complexity
          </span>
        </h2>

        {/* Subtext */}
        <p className="mt-6 max-w-md text-balance text-sm md:text-base leading-relaxed text-muted-foreground font-body">
          Build smarter workflows, connect your favorite tools, and scale
          automation faster than ever before.
        </p>

        {/* CTA button */}
        <Link
          href="/login"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 font-body"
        >
          Login &amp; Start Building
          <ArrowRight className="h-4 w-4" />
        </Link>
      </motion.div>
    </section>
  );
}
