"use client";

import { useEffect, useState } from "react";
import {
  Boxes,
  Loader2,
  X,
  PlayCircle,
  BookOpen,
  ExternalLink,
  Lightbulb,
  Cpu,
  ListChecks,
} from "lucide-react";

import { anthropicKeyHeader } from "@/lib/aiKey";

type Guide = {
  use?: string;
  whatItDoes?: string;
  steps?: string[];
  videoQuery?: string;
  docTopic?: string;
};

// A broad set of n8n nodes across categories. The well-known ones have direct
// doc URLs in DOC_URLS below; the rest fall back to a first-result redirect
// that still lands on the real docs.n8n.io page.
const TOOLS: string[] = [
  // Core & flow
  "Webhook",
  "HTTP Request",
  "Schedule Trigger",
  "Manual Trigger",
  "Code",
  "Set",
  "IF",
  "Switch",
  "Merge",
  "Filter",
  "Split In Batches",
  "Split Out",
  "Aggregate",
  "Limit",
  "Sort",
  "Remove Duplicates",
  "Rename Keys",
  "Compare Datasets",
  "Wait",
  "No Operation",
  "Stop And Error",
  "Execute Workflow",
  "Execute Command",
  "SSH",
  "Respond to Webhook",
  "Error Trigger",
  "Crypto",
  "Date & Time",
  "Edit Image",
  "HTML",
  "XML",
  "Markdown",
  "Extract From File",
  "Convert to File",
  "Compression",
  "RSS Read",
  "FTP",
  "Email Send",
  "Email Trigger (IMAP)",
  "Form Trigger",
  "Chat Trigger",
  // Google
  "Gmail",
  "Google Sheets",
  "Google Drive",
  "Google Calendar",
  "Google Docs",
  "Google Contacts",
  "Google Tasks",
  // Microsoft
  "Microsoft Teams",
  "Microsoft Outlook",
  "Microsoft Excel 365",
  "Microsoft OneDrive",
  // Messaging
  "Slack",
  "Discord",
  "Telegram",
  "WhatsApp Business Cloud",
  "Mattermost",
  "Rocket.Chat",
  "Matrix",
  // Productivity / PM
  "Notion",
  "Airtable",
  "Trello",
  "Asana",
  "Jira",
  "ClickUp",
  "Monday.com",
  "Todoist",
  "Linear",
  // Dev
  "GitHub",
  "GitLab",
  "Bitbucket",
  // CRM
  "HubSpot",
  "Salesforce",
  "Pipedrive",
  "Zoho CRM",
  // Email / marketing
  "Mailchimp",
  "SendGrid",
  "Mailgun",
  "Mailjet",
  "Postmark",
  // Comms / SMS
  "Twilio",
  "Vonage",
  // Payments / finance
  "Stripe",
  "PayPal",
  "QuickBooks Online",
  "Xero",
  // E-commerce
  "Shopify",
  "WooCommerce",
  // Support
  "Zendesk",
  "Freshdesk",
  "Intercom",
  // Forms / scheduling
  "Calendly",
  "Cal.com",
  "Typeform",
  "Jotform",
  "SurveyMonkey",
  // CMS / social
  "Webflow",
  "WordPress",
  "Ghost",
  "Twitter/X",
  "LinkedIn",
  "Facebook Graph API",
  "YouTube",
  "Reddit",
  // Storage
  "Dropbox",
  "Box",
  "AWS S3",
  "AWS SES",
  "AWS Lambda",
  "AWS DynamoDB",
  // Databases
  "Postgres",
  "MySQL",
  "MongoDB",
  "Redis",
  "Supabase",
  "Snowflake",
  "Microsoft SQL",
  "Elasticsearch",
  // AI / vector
  "OpenAI",
  "Anthropic Chat Model",
  "Google Gemini Chat Model",
  "Hugging Face",
  "Cohere",
  "Mistral Cloud",
  "Ollama",
  "Pinecone Vector Store",
  "Qdrant Vector Store",
];

const ytSearch = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`n8n ${q}`)}`;

// Direct n8n docs pages for the nodes in the grid (built from n8n's stable
// /integrations/builtin URL scheme), so "Read the n8n docs" lands on the
// actual page rather than a search results list.
const CORE = "https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.";
const APP = "https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.";
const DOC_URLS: Record<string, string> = {
  Webhook: `${CORE}webhook/`,
  "HTTP Request": `${CORE}httprequest/`,
  "Schedule Trigger": `${CORE}scheduletrigger/`,
  Code: `${CORE}code/`,
  IF: `${CORE}if/`,
  Switch: `${CORE}switch/`,
  Set: `${CORE}set/`,
  Merge: `${CORE}merge/`,
  "Split In Batches": `${CORE}splitinbatches/`,
  Gmail: `${APP}gmail/`,
  "Google Sheets": `${APP}googlesheets/`,
  "Google Drive": `${APP}googledrive/`,
  Slack: `${APP}slack/`,
  Discord: `${APP}discord/`,
  Telegram: `${APP}telegram/`,
  Airtable: `${APP}airtable/`,
  Notion: `${APP}notion/`,
  Postgres: `${APP}postgres/`,
  Twilio: `${APP}twilio/`,
  HubSpot: `${APP}hubspot/`,
  GitHub: `${APP}github/`,
};

// Fallback: DuckDuckGo "\" bang jumps straight to the first result (a real
// docs.n8n.io page) instead of showing a search list.
const docFirstResult = (q: string) =>
  `https://duckduckgo.com/?q=${encodeURIComponent(`\\site:docs.n8n.io ${q}`)}`;

const docUrl = (tool: string, topic?: string) =>
  DOC_URLS[tool] ?? docFirstResult(topic ?? `${tool} node`);

export default function IntegrationsPage() {
  const [selected, setSelected] = useState<string | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function openTool(tool: string) {
    setSelected(tool);
    setGuide(null);
    setError("");

    // Serve a cached guide if we've fetched this node before, so we never
    // re-call the AI for the same node (saves API quota).
    try {
      const cached = localStorage.getItem(`velocity_guide_${tool}`);
      if (cached) {
        setGuide(JSON.parse(cached));
        return;
      }
    } catch {
      // ignore cache read errors
    }

    setLoading(true);
    try {
      const res = await fetch("/api/integration-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...anthropicKeyHeader() },
        body: JSON.stringify({ tool }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not load the guide.");
      } else {
        setGuide(json);
        try {
          localStorage.setItem(`velocity_guide_${tool}`, JSON.stringify(json));
        } catch {
          // ignore cache write errors
        }
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function close() {
    setSelected(null);
    setGuide(null);
    setError("");
  }

  // Close the panel on Escape.
  useEffect(() => {
    if (!selected) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <div className="px-6 py-6 md:px-8">
      <div className="flex items-center gap-2">
        <Boxes className="h-5 w-5 text-foreground" />
        <h1 className="text-2xl font-semibold tracking-tight text-foreground font-body">
          Integration Guide
        </h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground font-body">
        Pick a tool to learn what it does and how to integrate it in n8n, step by
        step, with a video and the docs.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {TOOLS.map((tool) => (
          <button
            key={tool}
            onClick={() => openTool(tool)}
            className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-left text-sm font-medium text-foreground transition-colors hover:border-ring hover:bg-muted font-body"
          >
            <Boxes className="h-4 w-4 shrink-0 text-muted-foreground" />
            {tool}
          </button>
        ))}
      </div>

      {/* Guide panel */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50"
          onClick={close}
        >
          <div
            className="h-full w-full max-w-md overflow-y-auto border-l border-border bg-background p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-semibold tracking-tight text-foreground font-body">
                {selected}
              </h2>
              <button
                onClick={close}
                aria-label="Close"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Direct link to the official n8n docs — available immediately,
                independent of the AI guide. */}
            <a
              href={docUrl(selected)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted font-body"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                Open in n8n docs
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </a>

            {/* Tutorial video — also independent of the AI guide. */}
            <a
              href={ytSearch(guide?.videoQuery ?? `${selected} node`)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-muted font-body"
            >
              <span className="flex items-center gap-2">
                <PlayCircle className="h-4 w-4 text-muted-foreground" />
                Watch a tutorial
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </a>

            {loading && (
              <div className="mt-8 flex items-center gap-2 text-sm text-muted-foreground font-body">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading guide…
              </div>
            )}

            {error && (
              <p className="mt-6 text-sm text-red-500 font-body">{error}</p>
            )}

            {guide && (
              <div className="mt-6 flex flex-col gap-5">
                {guide.whatItDoes && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      <Cpu className="h-3.5 w-3.5" />
                      What it does
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-foreground font-body">
                      {guide.whatItDoes}
                    </p>
                  </div>
                )}

                {guide.use && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      <Lightbulb className="h-3.5 w-3.5" />
                      When to use it
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-foreground font-body">
                      {guide.use}
                    </p>
                  </div>
                )}

                {guide.steps && guide.steps.length > 0 && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground font-body">
                      <ListChecks className="h-3.5 w-3.5" />
                      How to integrate it
                    </h3>
                    <ol className="mt-3 flex flex-col gap-2">
                      {guide.steps.map((s, i) => (
                        <li key={i} className="flex gap-3">
                          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-muted text-[0.7rem] font-medium text-foreground font-body">
                            {i + 1}
                          </span>
                          <p className="text-sm leading-relaxed text-foreground font-body">
                            {s}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
