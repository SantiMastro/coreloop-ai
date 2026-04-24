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
    const { apiKey, project, primaryCurrency, secondaryCurrency, sinks, faucets, hasPremium, monetizationModel } = await req.json();

    if (!apiKey?.startsWith("sk-ant-")) {
      return Response.json({ error: "Invalid API key" }, { status: 401 });
    }

    const projectCtx = project?.name
      ? `Project: ${project.name} (${project.genre || "game"})${project.platform ? ` — ${project.platform}` : ""}`
      : "";

    const ragContext = await searchRAG(
      `economy design ${monetizationModel} ${project?.genre ?? ""} currency balance`,
      project?.genre ?? null
    );

    const system = `You are a senior economy designer with deep expertise in game monetization and balance. Provide rigorous, numbers-focused economy analysis.

${projectCtx ? `PROJECT CONTEXT:\n${projectCtx}\n\n` : ""}Structure your output as:

## Economy Overview
Summarize the economy model and its design intent.

## Faucet Analysis
| Source | Currency | Rate | Notes |
|--------|----------|------|-------|
List every income source with estimated per-hour rates.

## Sink Analysis
| Sink | Currency | Cost | Priority | Pressure |
|------|----------|------|----------|---------|
List every spending destination with costs and player motivation.

## Flow Diagram
Describe the currency flow: how money enters, circulates, and leaves the system.

## Balance Assessment
Analyze the ratio of faucets to sinks. Flag any inflation or deflation risks with specific mechanisms.

## Inflation Risk Assessment
Rate inflation risk (Low/Medium/High) and explain the exact mechanism that would cause inflation.

## Monetization Integration
How does the premium/monetization layer interact with the core economy? Where are the friction points?

## Balance Targets
Specific target values: how much currency should a player have at session start, mid-game, late-game?

## Recommendations
3-5 concrete adjustments with rationale and numbers.

${ragContext}`;

    const userMessage = `Build an economy design for:
- Primary currency: ${primaryCurrency}
- Secondary currency: ${secondaryCurrency || "None"}
- Main sinks: ${sinks}
- Faucets: ${faucets}
- Premium currency: ${hasPremium ? "Yes" : "No"}
- Monetization model: ${monetizationModel}`;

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
