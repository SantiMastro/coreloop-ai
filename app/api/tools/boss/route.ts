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
    const { apiKey, project, bossName, bossRole, phaseCount, attackTypes, difficultyPosition, requiredAbility, uniqueMechanic } = await req.json();

    if (!apiKey?.startsWith("sk-ant-")) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const projectCtx = project?.name
      ? `Project: ${project.name} (${project.genre || "game"})`
      : "";

    const ragContext = await searchRAG(
      `boss design ${project?.genre ?? ""} ${bossName} phase ${attackTypes?.join(" ")}`,
      project?.genre ?? null
    );

    const system = `You are a senior level designer specializing in boss encounter design. Create detailed, engaging boss encounters with clear teaching moments and satisfying challenge arcs.

${projectCtx ? `PROJECT CONTEXT:\n${projectCtx}\n\n` : ""}Structure your output as:

## Boss Overview
Name, role, narrative position, design intent (what skill does this boss test?).

## Phase Breakdown
For each phase, include: health threshold, behavioral shift, new attack introduced, difficulty spike reason.

## Attack Catalog
| Attack Name | Type | Telegraph | Avoidance | Damage | Frequency |
|-------------|------|-----------|-----------|--------|-----------|
Every attack with specific values. Telegraph = what the player sees before the attack. Avoidance = the correct response.

## Arena Design
Describe the arena: layout, hazards, interactive elements, how the space changes across phases.

## Teaching Arc
What does the player learn in each phase? How does the boss build on earlier lessons?

## Reward Design
Drop table, narrative resolution, what makes defeating this boss feel earned.

## Narrative Role
How this boss fits into the story. What does the fight communicate about the world?

## Implementation Notes (Programmers)
State machine overview, key variables, difficulty scaling parameters, edge cases.

${ragContext}`;

    const userMessage = `Design a boss encounter:
- Name and story role: ${bossName} — ${bossRole}
- Phases: ${phaseCount}
- Attack types: ${attackTypes?.join(", ") || "unspecified"}
- Difficulty position: ${difficultyPosition}
- Required ability to reach this boss: ${requiredAbility || "None"}
- Unique mechanic: ${uniqueMechanic || "None"}`;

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
