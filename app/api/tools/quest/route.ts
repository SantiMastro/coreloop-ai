import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createServerClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

async function searchRAG(query: string, genre: string | null): Promise<string> {
  try {
    const embedding = await generateEmbedding(query);
    const supabase = createServerClient();
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: embedding,
      match_threshold: 0.65,
      match_count: 5,
      filter_genre: genre,
    });
    if (error || !data || data.length === 0) return "";
    return "\n\n[KNOWLEDGE BASE]\n" + (data as { content: string }[]).map(c => c.content).join("\n---\n");
  } catch { return ""; }
}

export async function POST(req: NextRequest) {
  try {
    const { apiKey, project, questType, questGiver, coreAction, rewardType, estimatedLength, specialMechanic } = await req.json();

    if (!apiKey?.startsWith("sk-ant-")) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const projectCtx = project?.name
      ? `Project: ${project.name} (${project.genre || "game"})${project.notes ? `\nNotes: ${project.notes}` : ""}`
      : "";

    const ragContext = await searchRAG(
      `quest design ${questType} ${coreAction} ${project?.genre ?? ""}`,
      project?.genre ?? null
    );

    const system = `You are a senior narrative and systems designer specializing in quest design. Create quests that serve both narrative and gameplay goals simultaneously.

${projectCtx ? `PROJECT CONTEXT:\n${projectCtx}\n\n` : ""}Structure your output as:

## Quest Overview
Title, type, one-sentence hook, estimated length.

## Quest Objectives
| # | Objective | Type | Optional? |
|---|-----------|------|-----------|
Primary and optional objectives with clear success criteria.

## Quest Flow
Step-by-step walkthrough from discovery to completion. Include decision points.

## Dialogue Hooks
Key dialogue moments: quest-giver intro, mid-quest check-in (if any), completion. Focus on tone and information conveyed.

## Failure States
| Failure Condition | Consequence | Recoverable? |
|-------------------|-------------|--------------|

## Reward Breakdown
| Reward | Type | Amount | Condition |
|--------|------|--------|-----------|

## Design Notes
Why this quest is worth the player's time. What it teaches or reveals. Any design risks.

## Variant Ideas
2 quick variants that use the same bones but offer different player experiences.

${ragContext}`;

    const userMessage = `Generate a quest design:
- Quest type: ${questType}
- Quest giver: ${questGiver}
- Core action: ${coreAction}
- Reward type: ${rewardType}
- Estimated length: ${estimatedLength}
- Special mechanic: ${specialMechanic || "None"}`;

    const client = new Anthropic({ apiKey });
    const encoder = new TextEncoder();

    const stream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: userMessage }],
    });

    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`));
            }
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (err) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: String(err) })}\n\n`));
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
    });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
