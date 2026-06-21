import { NextResponse } from "next/server";

import { geminiJson, hasGemini } from "@/lib/gemini";

function extractJson(s: string): string {
  const fenced = s.replace(/```(?:json)?/gi, "").trim();
  const a = fenced.indexOf("{");
  const b = fenced.lastIndexOf("}");
  return a !== -1 && b !== -1 ? fenced.slice(a, b + 1) : fenced;
}

export const maxDuration = 60;

const SYSTEM = `You are Velocity, an expert at building n8n automation workflows.
Given a plain-English description, design a complete, valid n8n workflow.

Respond with ONLY a JSON object (no markdown, no prose outside the JSON) of this shape:
{
  "name": "Short workflow name",
  "summary": "1-2 sentence plain-English summary of what the workflow does",
  "services": [{ "name": "Service name (e.g. Gmail)", "reason": "why it's needed" }],
  "steps": [{ "title": "Step title", "detail": "what this node does" }],
  "workflow": { ...a valid n8n workflow JSON with "nodes" and "connections"... }
}

The "workflow" must be a complete, valid n8n export that imports cleanly, of this shape:
{
  "name": "Workflow name",
  "nodes": [
    {
      "id": "unique-id-1",
      "name": "Node Name",
      "type": "n8n-nodes-base.<node> OR @n8n/n8n-nodes-langchain.<node>",
      "typeVersion": 1,
      "position": [x, y],
      "parameters": {},
      "credentials": { "<credType>": { "id": "REPLACE_ME", "name": "<service> account" } }
    }
  ],
  "connections": { "Source Node Name": { "main": [[{ "node": "Target Node Name", "type": "main", "index": 0 }]] } },
  "active": false,
  "settings": { "executionOrder": "v1" }
}
Rules: begin with a trigger node; lay nodes left-to-right starting at [240,300]
adding ~260 to x per step (offset branches ±160 on y); "connections" keys are the
SOURCE node NAME; for AI/agent flows use @n8n/n8n-nodes-langchain nodes with
ai_languageModel / ai_memory / ai_tool / ai_embedding connection types; add a
"credentials" placeholder on every node needing auth; output strictly valid JSON.
Make it COMPLETE, not a stub: use the most specific real n8n node for each service
(n8n-nodes-base.gmail, .slack, .googleSheets, .telegram, .notion, .airtable,
.twilio, .openAi, .set, .if, .switch, .code, .merge, .splitInBatches,
.scheduleTrigger, .webhook, .respondToWebhook; use .httpRequest only when no
dedicated node exists). Include the control/logic nodes the task needs
(If/Switch/Set/Code/Merge/SplitInBatches). Never use generic or placeholder nodes.
Keep each node's "parameters" as an empty object {} unless you are 100% certain a
property name exists for that exact node type and typeVersion — n8n rejects invented
parameter properties on import ("Could not find property option"), so prefer {}.
ALSO add 2-3 "n8n-nodes-base.stickyNote" nodes (typeVersion 1) that document the
workflow like official n8n templates: a "Try it out / setup" note and notes
explaining the main sections. Each sticky note uses
parameters {"content":"## Heading\\nShort markdown instructions","width":320,"height":240,"color":<1-7>},
positioned near the nodes it describes (offset above on a smaller y, or to the side).
Sticky notes must NOT appear in "connections".`;

export async function POST(req: Request) {
  const { prompt } = await req.json();

  if (!prompt || typeof prompt !== "string") {
    return NextResponse.json({ error: "A prompt is required." }, { status: 400 });
  }

  if (!hasGemini()) {
    return NextResponse.json(
      { error: "AI isn't configured yet. Add GEMINI_API_KEY to .env.local." },
      { status: 500 }
    );
  }

  try {
    const text = await geminiJson({ system: SYSTEM, user: prompt, maxTokens: 8000 });

    let data;
    try {
      data = JSON.parse(extractJson(text));
    } catch {
      return NextResponse.json(
        { error: "The model returned an unexpected format. Try rephrasing." },
        { status: 502 }
      );
    }

    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Generation failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
