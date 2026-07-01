import { NextResponse } from "next/server";

import { getAuth } from "@/lib/auth";
import { extractWorkflowJsonsFromContent } from "@/lib/extractWorkflow";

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

  const { data: conversations, error: convoError } = await auth.db
    .from("conversations")
    .select("id, title")
    .eq("user_id", auth.userId)
    .order("updated_at", { ascending: false });

  if (convoError) {
    console.error("[workflows:GET conversations]", convoError);
    return NextResponse.json({ error: "Could not load workflows." }, { status: 500 });
  }

  const conversationList = conversations ?? [];
  if (conversationList.length === 0) {
    return NextResponse.json({ workflows: [] satisfies WorkflowItem[] });
  }

  const titleByConversation = new Map(
    conversationList.map((c) => [c.id, c.title] as const),
  );

  const { data: messages, error: msgError } = await auth.db
    .from("messages")
    .select("id, conversation_id, role, content, created_at")
    .eq("role", "assistant")
    .in(
      "conversation_id",
      conversationList.map((c) => c.id),
    )
    .order("created_at", { ascending: false });

  if (msgError) {
    console.error("[workflows:GET messages]", msgError);
    return NextResponse.json({ error: "Could not load workflows." }, { status: 500 });
  }

  const workflows: WorkflowItem[] = [];
  for (const message of messages ?? []) {
    const conversationTitle =
      titleByConversation.get(message.conversation_id) ?? "Workflow";
    const workflowJsons = extractWorkflowJsonsFromContent(message.content);
    if (workflowJsons.length === 0) continue;

    workflowJsons.forEach((workflowJson, index) => {
      workflows.push({
        id: `${message.id}:${index}`,
        conversationId: message.conversation_id,
        title: workflowTitle(workflowJson, conversationTitle),
        conversationTitle,
        created_at: message.created_at,
      });
    });
  }

  return NextResponse.json({ workflows });
}
