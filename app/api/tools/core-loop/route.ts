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
    const { apiKey, project, playerAction, immediateReward, progressionHook, sessionEndTrigger, reengagementHook } = await req.json();

    if (!apiKey?.startsWith("sk-ant-")) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const projectCtx = project?.name
      ? `Project: ${project.name} (${project.genre || "game"})${project.pillars ? `\nPillars: ${project.pillars}` : ""}`
      : "";

    const ragContext = await searchRAG(
      `core loop design ${project?.genre ?? ""} ${playerAction} ${progressionHook}`,
      project?.genre ?? null
    );

    const system = `You are a senior game designer specializing in core loop design. Analyze and design core game loops with deep expertise. Use concrete examples with specific timing, numbers, and mechanisms.

${projectCtx ? `PROJECT CONTEXT:\n${projectCtx}\n\n` : ""}Structure your output as:

## Core Loop Diagram
Describe the loop visually using arrows and labels: Action → Reward → Hook → Action

## Loop Component Analysis
Break down each component with: what it does, why it creates engagement, specific implementation details.

## Second-Order Effects
What emerges from this loop over time? What player behaviors does it encourage? What are the long-term consequences?

## Session Structure
How does this loop create a natural session arc? Where are the start/end moments?

## Design Risks
Specific failure modes for each risk. Explain the exact mechanism by which the loop could break.

## Recommendations
3-5 concrete improvements with rationale. Include specific numbers where relevant.

## Comparable Loops
2-3 examples from real games with similar loops — what works in those and what this design can learn.

${ragContext}`;

    const userMessage = `Design a core loop with these components:
- Player action: ${playerAction}
- Immediate reward: ${immediateReward}
- Progression hook: ${progressionHook}
- Session end trigger: ${sessionEndTrigger}
- Re-engagement hook: ${reengagementHook}`;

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
