"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus } from "lucide-react";

const EASE = [0.23, 1, 0.32, 1] as const;

type QA = { question: string; answer: string };

const FAQS: QA[] = [
  {
    question: "What is Velocity?",
    answer:
      "Velocity is an AI copilot for workflow automation. Describe what you want in plain English and it builds, connects, and deploys complete workflows for you.",
  },
  {
    question: "Do I need to know how to code?",
    answer:
      "No. Velocity generates complete workflows from natural language and wires up your integrations automatically, so anyone on your team can build automations.",
  },
  {
    question: "Which tools and apps does Velocity connect to?",
    answer:
      "Velocity works with the tools you already use — databases, APIs, chat, email, and spreadsheets — through 300+ integrations and MCP support.",
  },
  {
    question: "How does Velocity handle errors?",
    answer:
      "Velocity monitors your workflows and helps you catch and resolve errors before they slow you down, with clear suggestions for every failure.",
  },
  {
    question: "Is my data secure?",
    answer:
      "Yes. Your credentials and data stay under your control with enterprise-grade security, and workflows run only when you decide.",
  },
  {
    question: "How do I get started?",
    answer:
      "Sign in, describe your first workflow, and Velocity builds it in seconds. The open beta is free to start.",
  },
];

export default function FAQ() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="relative w-full bg-background px-6 pb-24 md:pb-32">
      <div className="mx-auto max-w-3xl">
        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, ease: EASE }}
          className="text-center font-tech text-3xl md:text-4xl font-normal tracking-tight text-foreground"
        >
          Frequently asked questions
        </motion.h2>

        {/* Accordion */}
        <div className="mt-12 divide-y divide-border border-y border-border">
          {FAQS.map((faq, i) => {
            const isOpen = open === i;
            return (
              <div key={faq.question}>
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left font-body"
                  aria-expanded={isOpen}
                >
                  <span className="text-base md:text-lg font-medium text-foreground">
                    {faq.question}
                  </span>
                  <Plus
                    className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 ${
                      isOpen ? "rotate-45" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <p className="pb-5 pr-8 text-sm md:text-base leading-relaxed text-muted-foreground font-body">
                        {faq.answer}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
