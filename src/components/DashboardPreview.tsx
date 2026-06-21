"use client";

import { motion } from "motion/react";

export default function DashboardPreview() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.5, ease: [0.23, 1, 0.32, 1] }}
      className="mt-8 w-full max-w-5xl"
    >
      {/* Frosted glass wrapper */}
      <div
        className="rounded-2xl overflow-hidden p-3 md:p-4"
        style={{
          background: "rgba(255, 255, 255, 0.4)",
          border: "1px solid rgba(255, 255, 255, 0.5)",
          boxShadow: "var(--shadow-dashboard)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/dashboard.png"
          alt="Nexora dashboard preview"
          className="block w-full rounded-xl border border-border select-none pointer-events-none"
          draggable={false}
        />
      </div>
    </motion.div>
  );
}
