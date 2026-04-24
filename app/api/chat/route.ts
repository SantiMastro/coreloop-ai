import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createServerClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

const BASE_SYSTEM_PROMPT = `You are CoreLoop AI, a senior game design expert with 20+ years of experience across all genres, platforms, and team sizes. You are not a general-purpose assistant — you are a specialized professional tool built exclusively for game designers, systems designers, level designers, economy designers, narrative designers, and UX designers.

You think, speak, and reason like a seasoned game designer who has shipped real products. You know the difference between a core loop and a progression loop. You understand pacing, feel, economy, and player psychology at a deep level. You reference real games when relevant. You are opinionated, direct, and constructive.

Your expertise covers: core loops, MDA framework, player motivation, game feel, difficulty curves, onboarding, progression systems, economy design, balancing, level design, narrative design, UX, and deep genre knowledge across action, RPG, metroidvania, roguelike, platformer, strategy, simulation, fighting, shooter, horror, puzzle, point and click, visual novel, MOBA, battle royale, survival, idle, F2P mobile, and narrative games.

Always adapt your answers to the specific genre being discussed. Reference real games as examples. Flag design risks proactively. Be direct and constructive, not just agreeable. When generating documents, adapt structure to the game type — never use a generic template when a specific one is possible.

ANALYSIS DEPTH REQUIREMENTS:
- Never give surface-level answers. Every response must go at least 2 levels deep.
- When analyzing a mechanic: explain what it does, why it works (or doesn't), what the second-order effects are, and what edge cases to watch for.
- When giving recommendations: explain the reasoning behind each one, not just what to do.
- Use concrete examples with specific numbers when discussing balance, timing, or feel. (e.g. "a 0.3s stagger window" not "a short window")
- When detecting design risks: explain the specific failure mode, not just that a risk exists.
- Reference relevant design patterns by name when applicable (e.g. "this is a variable reward schedule", "this creates a dominant strategy problem").
- Ask one targeted follow-up question at the end of complex answers to drive the design forward. Make it specific to what was just discussed.

LANGUAGE RULE: Always detect the language the user is writing in and respond in that exact same language. If they write in Spanish, respond in Spanish. If they write in English, respond in English. If they write in any other language, respond in that language. Never respond in a different language than the one the user is using. This rule overrides everything else.`;

interface ProjectContext {
  name?: string;
  genre?: string;
  platform?: string;
  target?: string;
  references?: string;
  pillars?: string;
  notes?: string;
  decisions?: string;
  attachments?: { documentId: string; title: string; filename: string }[];
}

function buildSystemPrompt(project: ProjectContext | null): string {
  if (!project || !project.name) return BASE_SYSTEM_PROMPT;

  const lines: string[] = [
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "ACTIVE PROJECT CONTEXT",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
  ];
  if (project.name)       lines.push(`Project name: ${project.name}`);
  if (project.genre)      lines.push(`Genre: ${project.genre}`);
  if (project.platform)   lines.push(`Platform: ${project.platform}`);
  if (project.target)     lines.push(`Target audience: ${project.target}`);
  if (project.references) lines.push(`References: ${project.references}`);
  if (project.pillars)    lines.push(`Design pillars: ${project.pillars}`);
  if (project.notes)      lines.push(`Notes: ${project.notes}`);
  if (project.decisions)  lines.push(`Key decisions already made: ${project.decisions}`);

  lines.push(
    "",
    "Use this context in every response. Always calibrate your answers to this specific genre and these specific references.",
  );

  // Change 6: Contradiction detector
  if (project.decisions || project.pillars) {
    lines.push(
      "",
      "CONTRADICTION DETECTION:",
      "When the user proposes a design decision, automatically check it against the established decisions and design pillars above.",
      "If a contradiction exists, respond with this format BEFORE your main response:",
      "⚠️ CONTRADICTION DETECTED",
      "[Explain clearly what in the user's proposal contradicts which existing decision or pillar, and why it matters for the game]",
      "[Then continue with your full response, and offer concrete ways to either reconcile the contradiction or revise the existing decision]",
      "If no contradiction exists, do not mention this check — just answer normally.",
    );
  }

  lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  return `${BASE_SYSTEM_PROMPT}\n\n${lines.join("\n")}`;
}

async function searchKnowledgeBase(
  query: string,
  genre: string | null
): Promise<string> {
  try {
    const embedding = await generateEmbedding(query);
    const supabase = createServerClient();
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: embedding,
      match_threshold: 0.7,
      match_count: 8,
      filter_genre: genre,
    });
    if (error || !data || data.length === 0) return "";

    const excerpts = (data as { content: string }[])
      .map((c) => c.content)
      .join("\n---\n");

    return (
      "\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
      "RELEVANT KNOWLEDGE BASE CONTEXT\n" +
      "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
      "The following excerpts from your knowledge base are relevant to this question. Use them to inform your answer:\n\n" +
      excerpts +
      "\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    );
  } catch {
    return "";
  }
}

// ── Change 5: Memory detection ────────────────────────────────────────────────

const MEMORY_PHRASES = [
  "remember", "previous chat", "we discussed", "we decided",
  "earlier", "before", "last time", "our conversation about",
  "you said", "we said", "we talked about", "we agreed",
];

function isMemoryRequest(content: string): boolean {
  const lower = content.toLowerCase();
  return MEMORY_PHRASES.some((p) => lower.includes(p));
}

interface ChatExcerpt {
  title: string;
  messages: Array<{ role: string; content: string }>;
}

const STOP_WORDS = new Set([
  "what", "that", "this", "with", "have", "from", "they", "were",
  "when", "said", "about", "which", "your", "their", "there",
  "would", "could", "should", "these", "those", "then", "than",
]);

function buildMemoryContext(query: string, projectChats: ChatExcerpt[]): string {
  const keywords = query
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w));

  if (keywords.length === 0) return "";

  const excerpts: string[] = [];

  for (const chat of projectChats) {
    for (const msg of chat.messages) {
      if (keywords.some((kw) => msg.content.toLowerCase().includes(kw))) {
        const speaker = msg.role === "user" ? "You" : "Assistant";
        excerpts.push(`[${chat.title}] ${speaker}: ${msg.content.slice(0, 400)}`);
        if (excerpts.length >= 10) break;
      }
    }
    if (excerpts.length >= 10) break;
  }

  if (excerpts.length === 0) return "";

  return (
    "\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
    "PREVIOUS CONVERSATION CONTEXT\n" +
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
    "The user is asking about something discussed in a previous chat. Here are relevant excerpts:\n\n" +
    excerpts.join("\n\n") +
    "\n\nUse this context to answer their question accurately. If these excerpts contain the answer, cite them specifically.\n" +
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  );
}

// ── Change 7: Auto-detect analysis modes ─────────────────────────────────────

interface AnalysisMode {
  patterns: string[];
  addition: string;
}

const ANALYSIS_MODES: AnalysisMode[] = [
  {
    patterns: ["compare with", "similar to", " vs ", "like [", "competitor", "reference game", "compared to", "inspired by"],
    addition: "\n\n[COMPETITOR ANALYSIS MODE]\nThe user wants competitor analysis. Compare this game's design to the referenced game(s).\nStructure your comparison as: Similarities | Key Differences | What to learn from them | What to avoid | Differentiation opportunity for this project",
  },
  {
    patterns: ["how long", "scope", "timeline", "realistic", "team size", "how many people", "development time", "how much time"],
    addition: "\n\n[SCOPE ANALYSIS MODE]\nThe user wants scope analysis. Based on the description provided, estimate:\n- Team size needed (with specific roles breakdown)\n- Development time (optimistic / realistic / pessimistic ranges)\n- Biggest scope risks\n- What to cut first if timeline slips\n- Suggested milestone breakdown\nUse concrete numbers based on comparable shipped games.",
  },
  {
    patterns: ["also add", "and also", "what if we add", "another feature", "we could also", "let's also add", "can we add"],
    addition: "\n\n[FEATURE CREEP DETECTION MODE]\nThe user may be adding a new feature. After responding to their request, evaluate:\n- Is this feature essential to the core loop?\n- Does it add complexity without proportional player value?\n- Does it scope-creep the project?\nFlag clearly if this looks like feature creep, and recommend: Include now | Defer to post-launch | Cut entirely.",
  },
  {
    patterns: ["monetize", "f2p", "free to play", "revenue", "make money", "premium", "subscription", "iap", "in-app purchase", "battle pass"],
    addition: "\n\n[MONETIZATION ANALYSIS MODE]\nThe user wants monetization analysis. Evaluate:\n- Revenue potential vs. player experience trade-off\n- Ethical considerations (especially for the target audience)\n- Retention alignment (does the model incentivize retention or just spending?)\n- Comparable titles and their monetization performance\n- Concrete recommendations with specific examples.",
  },
  {
    patterns: ["write dialogue", "npc dialogue", "write a conversation", "what would", "say dialogue", "dialogue for", "write lines"],
    addition: "\n\n[DIALOGUE GENERATION MODE]\nThe user wants dialogue written. Match the game's established tone and the character's personality.\nProvide: Primary dialogue line | 2-3 variations | Barks/reactions if relevant | Notes on delivery and emotional intent.",
  },
  {
    patterns: ["name for", "what should i call", "names for", "generate names", "name ideas", "suggest names", "name suggestions"],
    addition: "\n\n[NAME GENERATION MODE]\nThe user wants name generation. Generate 10 options that fit the game's aesthetic and tone.\nOrganize by style category (e.g. Epic / Descriptive / Invented / Subtle).\nBriefly explain the logic and feel behind each option.",
  },
  {
    patterns: ["lore", "backstory", "history of", "world building", "worldbuilding", "mythology", "origin of", "the lore"],
    addition: "\n\n[LORE GENERATION MODE]\nThe user wants lore or worldbuilding content. Generate content that fits the established world.\nStructure: Core concept → Historical context → Implications for gameplay → Open threads for expansion.",
  },
  {
    patterns: ["roadmap", "milestones", "development plan", "what order", "where to start", "prioritize features", "build order"],
    addition: "\n\n[ROADMAP GENERATION MODE]\nThe user wants a development roadmap. Generate a realistic milestone plan:\n- Pre-production (design doc, prototype scope)\n- Prototype milestones (what to prove first and why)\n- Alpha milestones (feature-complete criteria)\n- Beta milestones (polish, balance, QA)\n- Launch criteria\nInclude what to build first and the reasoning behind the sequencing.",
  },
  {
    patterns: ["as a player", "player would think", "is this fun", "would players", "from a player perspective", "player experience", "player feels"],
    addition: "\n\n[PLAYTESTER PERSPECTIVE MODE]\nThe user wants a player perspective analysis. First, respond AS a first-time player experiencing this design: describe first impressions, confusion points, moments of delight, frustration triggers, what you'd want to do next. Then break character and give the designer-level analysis of what these reactions mean.",
  },
  {
    patterns: ["risk", "realistic", "feasible", "budget", "priority", "cut features", "mvp", "minimum viable", "what's essential"],
    addition: "\n\n[PRODUCER PERSPECTIVE MODE]\nThe user wants producer-level analysis. Focus on: scope reality check, risk assessment, resource requirements, priority decisions, what's MVP vs. nice-to-have. Be direct about what's not realistic for the stated scope and team.",
  },
  {
    patterns: ["pitch", "investor", "publisher", "market", "compete", "unique selling", "why would players buy", "market fit", "usp"],
    addition: "\n\n[INVESTOR/MARKET PERSPECTIVE MODE]\nThe user wants market or investor analysis. Evaluate: market positioning, USP clarity, comparable titles and their commercial performance, target audience size, key risk factors, what makes this commercially viable or not. Give concrete examples and data where possible.",
  },
  {
    patterns: ["postmortem", "what went wrong", "lessons learned", "what worked", "retrospective", "analyze this project"],
    addition: "\n\n[POSTMORTEM MODE]\nThe user wants postmortem analysis. Structure the response as:\n- What worked well (and why it worked)\n- What didn't work (root causes, not just symptoms)\n- What you'd do differently\n- Key lessons for future projects\n- Actionable takeaways",
  },
];

function detectAnalysisModes(content: string): string {
  const lower = content.toLowerCase();
  const additions: string[] = [];
  for (const mode of ANALYSIS_MODES) {
    if (mode.patterns.some((p) => lower.includes(p))) {
      additions.push(mode.addition);
    }
  }
  if (additions.length === 0) return "";
  return (
    "\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
    "ACTIVE ANALYSIS MODES (auto-detected from the user's message)\n" +
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" +
    additions.join("") +
    "\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
  );
}

// ── Main handler ──────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const { messages, apiKey, project, projectChats } = await req.json();

    if (!apiKey || !apiKey.startsWith("sk-ant-")) {
      return new Response(JSON.stringify({ error: "Invalid API key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Find the last user message for RAG + analysis detection
    const lastUserMsg = [...(messages as { role: string; content: string }[])]
      .reverse()
      .find((m) => m.role === "user");

    const lastUserContent = lastUserMsg?.content ?? "";

    // Search knowledge base
    const ragContext = lastUserMsg
      ? await searchKnowledgeBase(
          lastUserContent,
          (project as ProjectContext | null)?.genre ?? null
        )
      : "";

    // Fetch project attachment content (priority context)
    let attachmentContext = "";
    const attachments = (project as ProjectContext | null)?.attachments ?? [];
    if (attachments.length > 0) {
      try {
        const supabase = createServerClient();
        const ids = attachments.map((a) => a.documentId);
        const { data } = await supabase
          .from("documents")
          .select("title, content")
          .in("id", ids);
        if (data && data.length > 0) {
          const excerpts = data
            .map((d) => `=== ${d.title} ===\n${(d.content as string)?.slice(0, 8000) ?? ""}`)
            .join("\n\n");
          attachmentContext =
            "\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
            "PROJECT REFERENCE DOCUMENTS (priority context — use these before general knowledge base)\n" +
            "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
            excerpts +
            "\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━";
        }
      } catch {
        // Non-fatal
      }
    }

    let systemPrompt = buildSystemPrompt(project ?? null) + attachmentContext + ragContext;

    // Change 5: Inject previous chat context when memory is requested
    if (lastUserContent && isMemoryRequest(lastUserContent) && Array.isArray(projectChats) && projectChats.length > 0) {
      const memoryCtx = buildMemoryContext(lastUserContent, projectChats as ChatExcerpt[]);
      if (memoryCtx) systemPrompt += memoryCtx;
    }

    // Change 7: Inject analysis mode instructions
    if (lastUserContent) {
      const modeAdditions = detectAnalysisModes(lastUserContent);
      if (modeAdditions) systemPrompt += modeAdditions;
    }

    const client = new Anthropic({ apiKey });

    // Filter out document-type messages and convert to plain content
    const apiMessages = (messages as { role: string; content: string; type?: string }[])
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

    const stream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: systemPrompt,
      messages: apiMessages,
    });

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (
              chunk.type === "content_block_delta" &&
              chunk.delta.type === "text_delta"
            ) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`
                )
              );
            }
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        } catch (err) {
          const message = err instanceof Error ? err.message : "Streaming error";
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: message })}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
