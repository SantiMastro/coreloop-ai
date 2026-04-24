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
    const { apiKey, project, levelName, levelPosition, primaryMechanic, secondaryMechanic, enemyTypes, hazards, mood, estimatedPlaytime, setPieces } = await req.json();

    if (!apiKey?.startsWith("sk-ant-")) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const projectCtx = project?.name
      ? `Project: ${project.name} (${project.genre || "game"})`
      : "";

    const ragContext = await searchRAG(
      `level design ${project?.genre ?? ""} ${primaryMechanic} ${mood}`,
      project?.genre ?? null
    );

    const system = `You are a senior level designer. Create detailed, playable level design briefs with clear structure, teaching sequences, and pacing rationale.

${projectCtx ? `PROJECT CONTEXT:\n${projectCtx}\n\n` : ""}Structure your output as:

## Level Overview
Name, position, estimated playtime, primary and secondary mechanics, mood.

## Teaching Sequence
How the level introduces mechanics: safe introduction → guided challenge → independent application. Include specific beat-by-beat moments.

## Room / Section Breakdown
| # | Section Name | Purpose | Mechanic Used | Enemy/Hazard | Mood |
|---|--------------|---------|---------------|--------------|------|
Walk through each section. Purpose = what does this section teach or do?

## Pacing Chart
Describe the tension curve: where are the peaks (hard moments), valleys (breathing room), and the climax?

## Enemy Placement Notes
Which enemies appear where and why. What does each placement teach the player?

## Secrets and Optional Content
Location, how to find it, what it rewards, skill required.

## Set Pieces
Required set pieces with brief description of the scripted moment.

## Visual Direction
Mood, color palette, landmark elements that help navigation.

## Implementation Checklist
Key things the level must have before it's complete.

${ragContext}`;

    const userMessage = `Generate a level design brief:
- Level name and position: ${levelName} — ${levelPosition}
- Primary mechanic introduced: ${primaryMechanic}
- Secondary mechanic: ${secondaryMechanic || "None"}
- Enemy types: ${enemyTypes || "Not specified"}
- Hazards: ${hazards || "None"}
- Mood/atmosphere: ${mood}
- Estimated playtime: ${estimatedPlaytime}
- Required set pieces: ${setPieces || "None"}`;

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
