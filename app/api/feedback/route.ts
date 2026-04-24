import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createServerClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

const FEEDBACK_SYSTEM = (focus: string, projectContext: string) => `You are reviewing game design content as a senior game designer with 20 years of shipped titles. Your job is to give honest, direct, professional feedback — not to encourage or be polite at the expense of being useful.

A bad idea should be called a bad idea, with explanation. A good idea should be praised with the specific reason it works.

${projectContext ? `PROJECT CONTEXT:\n${projectContext}\n\n` : ""}FOCUS AREA: ${focus}

Structure your feedback EXACTLY as:

## Strengths
What works well and why. Be specific — explain the mechanism behind each strength.

## Critical Issues
Problems that will hurt the game if not addressed. Be specific about the failure mode and why it matters. If there are no critical issues, say so plainly.

## Recommendations
Concrete, actionable improvements. Not vague suggestions — specific changes with rationale. Explain the reasoning behind each one.

## Risk Assessment
Rate each on Low / Medium / High with a one-sentence explanation:
- Design risk
- Technical risk
- Scope risk
- Market risk

## Verdict
One paragraph. Direct and honest. Call out the most important thing the designer needs to hear.

Do not add preamble. Start directly with ## Strengths.`;

async function searchForFeedback(content: string, genre: string | null): Promise<string> {
  try {
    const embedding = await generateEmbedding(content.slice(0, 1000));
    const supabase = createServerClient();
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: embedding,
      match_threshold: 0.65,
      match_count: 5,
      filter_genre: genre,
    });
    if (error || !data || data.length === 0) return "";
    const excerpts = (data as { content: string }[]).map(c => c.content).join("\n---\n");
    return "\n\n[KNOWLEDGE BASE CONTEXT — use to inform your feedback]\n" + excerpts;
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  try {
    const { apiKey, content, focus, project } = await req.json();

    if (!apiKey || !apiKey.startsWith("sk-ant-")) {
      return new Response(JSON.stringify({ error: "Invalid API key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (!content?.trim()) {
      return new Response(JSON.stringify({ error: "No content provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const projectContext = project?.name
      ? [
          `Name: ${project.name}`,
          project.genre ? `Genre: ${project.genre}` : "",
          project.platform ? `Platform: ${project.platform}` : "",
          project.pillars ? `Design pillars: ${project.pillars}` : "",
          project.decisions ? `Key decisions: ${project.decisions}` : "",
        ].filter(Boolean).join("\n")
      : "";

    const ragContext = await searchForFeedback(content, project?.genre ?? null);
    const systemPrompt = FEEDBACK_SYSTEM(focus ?? "Overall design quality", projectContext) + ragContext;

    const client = new Anthropic({ apiKey });
    const encoder = new TextEncoder();

    const stream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: "user", content: `Please review the following game design content:\n\n${content}` }],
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
          const message = err instanceof Error ? err.message : "Streaming error";
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: message })}\n\n`));
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
