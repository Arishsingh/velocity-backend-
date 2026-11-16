import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { extractWorkflowJsonsFromContent } from "@/lib/extractWorkflow";
import { col, type ConversationDoc, type MessageDoc } from "@/lib/mongo";

type WorkflowItem = {
  id: string;
  conversationId: string;
  title: string;
  conversationTitle: string;
  created_at: string;
};

function workflowTitle(
  workflowJson: string,
  fallback: string,
): string {
  try {
    const parsed = JSON.parse(workflowJson) as { name?: unknown };
    if (typeof parsed.name === "string" && parsed.name.trim()) {
      return parsed.name.trim();
    }
  } catch {
    // fall through to the conversation title
  }
  return fallback;
}

// GET /api/workflows — list every generated workflow for the user, newest first.
export async function GET(req: Request) {
  const auth = await getAuth(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const conversationList = await (await col<ConversationDoc>("conversations"))
      .find({ userId: auth.userId })
      .sort({ updatedAt: -1 })
      .toArray();

    if (conversationList.length === 0) {
      return NextResponse.json({ workflows: [] satisfies WorkflowItem[] });
    }

    const titleByConversation = new Map(
      conversationList.map((c) => [c._id, c.title] as const),
    );

    const messages = await (await col<MessageDoc>("messages"))
      .find({
        userId: auth.userId,
        role: "assistant",
        conversationId: { $in: conversationList.map((c) => c._id) },
      })
      .sort({ createdAt: -1 })
      .toArray();

    const workflows: WorkflowItem[] = [];
    for (const message of messages) {
      const conversationTitle =
        titleByConversation.get(message.conversationId) ?? "Workflow";
      const workflowJsons = extractWorkflowJsonsFromContent(message.content);
      if (workflowJsons.length === 0) continue;

      workflowJsons.forEach((workflowJson, index) => {
        workflows.push({
          id: `${message._id}:${index}`,
          conversationId: message.conversationId,
          title: workflowTitle(workflowJson, conversationTitle),
          conversationTitle,
          created_at: message.createdAt.toISOString(),
        });
      });
    }

    return NextResponse.json({ workflows });
  } catch (err) {
    console.error("[workflows:GET]", err);
    return NextResponse.json({ error: "Could not load workflows." }, { status: 500 });
  }
}
