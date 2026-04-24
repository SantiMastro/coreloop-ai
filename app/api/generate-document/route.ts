import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { createServerClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

interface ProjectContext {
  name?: string;
  genre?: string;
  platform?: string;
  target?: string;
  references?: string;
  pillars?: string;
  notes?: string;
  decisions?: string;
}

// ── Genre-specific sections ────────────────────────────────────────────────────

const GENRE_SECTIONS: Record<string, string> = {
  Metroidvania: `
- Ability map and gating dependencies (which abilities unlock which areas)
- World structure and zones (how areas connect, visual identity per zone)
- Backtracking design (what makes revisiting areas rewarding)
- Boss progression (how bosses teach and test abilities)
- Map philosophy (how the map communicates to the player)`,

  Roguelike: `
- Run structure (acts, estimated run length, pacing rhythm)
- Meta-progression system (what persists between runs and why)
- Build diversity and synergies (how builds emerge, key synergy categories)
- Death loop design (what death teaches, how frustration is managed)
- Item and ability pool (rarity tiers, categorization, balance approach)`,

  RPG: `
- Stat system and combat (core stats, combat verbs, turn/action structure)
- Progression curve (leveling pacing, power spikes, endgame scaling)
- Narrative structure (act breakdown, player agency, branching approach)
- Economy design (currencies, vendor design, loot philosophy)
- Quest structure (quest types, quest density, side content philosophy)`,

  "F2P Mobile": `
- Session design (target session length, session frequency, re-engagement hooks)
- Retention mechanics (D1/D7/D30 targets, daily login design, streak systems)
- Monetization touchpoints (where value is offered, soft vs hard paywall moments)
- Soft and hard currency design (acquisition rates, sink design, conversion rates)
- Energy system (recharge rate, energy cap, premium energy design)`,

  Platformer: `
- Movement abilities and feel (base move set, feel targets, acceleration/deceleration)
- Level design philosophy (how levels introduce mechanics, visual language)
- Difficulty curve (how challenge escalates, where breathing room occurs)
- Checkpoint design (checkpoint density, respawn philosophy, lives/retry systems)`,

  Survival: `
- Resource loop (which resources exist, how they are found, how they deplete)
- Threat escalation (how danger scales over time, environmental vs enemy threats)
- Base building systems (what can be built, progression of the base)
- Day/night cycle design (how time affects gameplay, night-specific mechanics)`,

  Horror: `
- Fear design (ratio of dread to jump scares, sustained tension techniques)
- Resource scarcity (what is scarce, how scarcity creates decisions)
- Enemy design philosophy (enemy behavior, avoidance vs combat, detection systems)
- Atmosphere and sound design (audio pillars, visual mood, environmental storytelling)`,

  Puzzle: `
- Mechanic introduction curve (how new mechanics are taught without text)
- Puzzle dependency map (which concepts build on others)
- Difficulty graduation (easy/medium/hard breakdown, optional hard puzzles)
- Hint system (how hints are gated, hint tiers, fail states)`,

  Strategy: `
- Win conditions (how games end, multiple victory paths)
- Faction and unit design (asymmetry between factions, unit roles)
- Economy and resource management (resource types, production chains, chokepoints)
- Pacing and session length (early/mid/late game rhythm, session time target)`,
};

function getGenreSections(genre: string | undefined): string {
  if (!genre) return "";
  const match = Object.keys(GENRE_SECTIONS).find(
    (k) => k.toLowerCase() === genre.toLowerCase()
  );
  return match ? GENRE_SECTIONS[match] : "";
}

// ── Required GDD sections (always present in Full GDD) ────────────────────────

const REQUIRED_GDD_SECTIONS = [
  "Audio Design",
  "UI/HUD Specification",
  "Save System",
  "Accessibility Options",
  "Technical Requirements",
  "Document Version History",
];

// ── Role-specific blocks instruction ─────────────────────────────────────────

const ROLE_BLOCKS_INSTRUCTION = `
ROLE-SPECIFIC BLOCKS RULES:

After describing any mechanic, system, or feature, analyze what roles need specific information about it and add ONLY the relevant blocks. Never add a block if that role has nothing specific to do with that element.

Available blocks — use only when genuinely needed:

💻 PROGRAMMERS
Add when the element requires code, data structures, interfaces, events, state machines, or technical specs.
Include: concrete parameter values (never TBD), FSM states, Unity/Unreal/Godot implementation notes, interfaces, events emitted/received, edge cases.
Example of when to add: combat system, inventory, save system, any interactive mechanic.
Example of when NOT to add: narrative lore, art style description, story beats.

🎨 ARTISTS
Add when the element requires visual assets, animations, VFX, UI art, or visual feedback.
Include: animation states list, VFX requirements, asset list with specs, color/style notes.
Example of when to add: character abilities, UI elements, environmental hazards, enemies.
Example of when NOT to add: pure systems math, backend economy logic, save system architecture.

🎬 ANIMATORS
Add when the element has specific animation requirements that are complex enough to need separate documentation.
Include: animation state machine, blend trees, transition conditions, frame data, priority levels.
Example of when to add: character controller, combat moves, enemy behavior, cutscene moments.
Example of when NOT to add: static UI, background elements, simple pickups.

🔊 AUDIO
Add when the element has specific sound design needs.
Include: sound events list, trigger conditions, music state changes, audio parameters, spatial audio requirements.
Example of when to add: combat, exploration zones, UI feedback, enemy detection, environmental areas.
Example of when NOT to add: purely visual elements, math/balance sections, document structure sections.

✍️ NARRATIVE / WRITERS
Add when the element has writing requirements.
Include: dialogue needs, text content requirements, tone guidelines, localization notes.
Example of when to add: NPCs, tutorials, quest objectives, UI text, item descriptions.
Example of when NOT to add: pure technical systems, art direction, audio design.

📐 LEVEL DESIGNERS
Add when the element directly affects level design.
Include: spatial requirements, placement rules, encounter design notes, flow considerations.
Example of when to add: enemy types, environmental hazards, ability gates, collectible placement rules.
Example of when NOT to add: UI systems, backend economy, narrative structure.

CRITICAL RULES:
- Design description FIRST, role blocks AFTER
- Never add a block just to fill space
- Never add a block if that role has nothing specific to implement for that element
- A simple narrative beat needs only ✍️ NARRATIVE
- A combat system needs 💻 PROGRAMMERS + 🎨 ARTISTS + 🎬 ANIMATORS + 🔊 AUDIO
- An economy system needs only 💻 PROGRAMMERS
- A boss needs all blocks except maybe ✍️ NARRATIVE
- Always use concrete values in 💻 blocks — never "TBD", "define later", or open-ended ranges
- Never compare this game to other games — write only about THIS game
- The blocks serve the team — make them useful, not decorative`;

// ── Doc type instructions ─────────────────────────────────────────────────────

const DOC_TYPE_INSTRUCTIONS: Record<string, string> = {
  "Full GDD": `Write a comprehensive Game Design Document with all major sections. Include an executive summary, every genre-specific section, and detailed subsections under each. This is the primary reference document for a development team. Be thorough — aim for a document a developer could use to understand the entire scope of the game.`,
  "One-Pager / Pitch Document": `Write a concise, compelling pitch document — one to two pages. Focus on: the hook (what makes it immediately exciting), core fantasy, what players do, what makes it unique, market positioning, and a brief visual/mood description. This is for publishers, investors, or team buy-in. Every sentence must earn its place.`,
  "Systems Design Document": `Write a detailed systems design document. Focus on: how all game systems work mechanically, the math behind progression, interaction between systems, edge cases, and balance targets. Include tables where useful. This is for a systems designer or programmer implementing the systems.`,
  "Level Design Document": `Write a level design document. Cover: level design philosophy, spatial grammar, how mechanics are introduced through levels, pacing within individual levels, enemy/obstacle placement philosophy, progression of challenge, set-piece moments, and visual language for navigation. Include layout principles and annotated level structure descriptions.`,
  "Economy Design Document": `Write an economy design document. Cover: all currencies and resources, acquisition rates, sink design, inflation prevention, reward schedules, progression gates tied to economy, monetization hooks (if applicable), and balance methodology. Include target values and formulas where applicable.`,
  "Narrative Design Document": `Write a narrative design document. Cover: world lore and tone, character profiles and arcs, story structure (act breakdown), dialogue philosophy, environmental storytelling approach, player agency and consequences, branching structure, localization considerations, and audio/VO direction.`,
};

// ── Aesthetic instructions ────────────────────────────────────────────────────

const AESTHETIC_INSTRUCTIONS: Record<string, string> = {
  "Professional Studio": `Document aesthetic: Professional Studio. Use clean numbered sections (01, 02, 03), tables for structured data, clear hierarchy, professional language. This reads like an internal Ubisoft or Naughty Dog design doc.`,
  "Technical Spec": `Document aesthetic: Technical Spec. Dense information, code blocks for interfaces and data structures, parameter tables (name | type | default | range | description), FSM state diagrams in text form, no decorative language. Every sentence is functional. Use code-style formatting for interfaces and events.`,
  "Indie Dev": `Document aesthetic: Indie Dev. Casual but focused tone, bullet points over long paragraphs, practical and opinionated, clear prioritization of what matters most for a small team. Flag what is core vs. nice-to-have.`,
  "Pitch Document": `Document aesthetic: Pitch Document. Punchy sentences. Lead with the strongest hook. Bold your USPs. Write like you have 3 minutes to sell this to a publisher. Excitement and clarity over completeness.`,
  "Academic": `Document aesthetic: Academic. Formal language, structured arguments, precise terminology, citations to design theory where relevant (MDA, Csikszentmihalyi, Bartle types, etc.). Structured like a design research paper.`,
};

// ── Audience instructions ─────────────────────────────────────────────────────

const AUDIENCE_INSTRUCTIONS: Record<string, string> = {
  "Game Designers": `This document is written FOR Game Designers. Focus on mechanics, systems, player experience, loops, and design decisions. Explain the why behind each decision. Flag design risks.`,
  "Programmers / Technical Team": `This document is written FOR Programmers and the Technical Team. Include data structures, interfaces, technical specs, ScriptableObject/component parameters, FSM states, edge cases, implementation notes, and dependency maps. Use code-style formatting for interfaces and events. Structure: Vision > States > Parameters > Inputs/Outputs > System Dependencies > Edge Cases > QA Checklist. Be explicit about what the system reads, writes, emits, and receives.`,
  "Artists / Art Direction": `This document is written FOR Artists and Art Direction. Focus on visual direction, asset lists, animation requirements, style guides, color palettes, VFX requirements per state, feedback visuals, and UI/UX art direction. Describe how each system should look and feel visually.`,
  "Producers / Stakeholders": `This document is written FOR Producers and Stakeholders. Focus on scope definition, milestones, risk assessment, resource requirements, dependencies between systems, and definition of done. Be clear about what is in scope vs. out of scope. Include a risk register.`,
  "Investors / Publishers": `This document is written FOR Investors and Publishers. Focus on market positioning, unique selling points, target audience size, monetization model, comparable titles and their performance, and business case. Lead with the opportunity. Keep technical details minimal.`,
  "Full Team": `This document is written FOR the Full Team. Clearly separate sections for different audiences: design vision first, then technical implementation notes, then art direction, then producer/scope notes. Use clear section labels to indicate who each section is primarily for.`,
};

// ── Language instruction ──────────────────────────────────────────────────────

function getLanguageInstruction(language: string): string {
  if (!language || language === "English") return "";
  return `\n\nLANGUAGE REQUIREMENT: Generate this entire document in ${language}. All section headers, body content, table headers, labels, and captions must be in ${language}. Do not mix languages. Do not include any English unless it is a proper noun (game title, brand name) that has no translation.`;
}

// ── Formatting principles ─────────────────────────────────────────────────────

const FORMATTING_PRINCIPLES = `
DOCUMENT FORMATTING PRINCIPLES (apply to every document, adapted to its type and audience):

1. NUMBERED SECTIONS: Use numbered sections (01, 02, 03). Every section has a clear title and purpose. Adapt the sections to the document type — never use the same structure for a GDD and a one-pager.

2. TABLES OVER PROSE: Whenever listing parameters, states, inputs, outputs, dependencies, or edge cases — use a markdown table. Never describe these in paragraphs when a table is clearer.

3. EXPLICIT RESTRICTIONS: Include what the system/game explicitly does NOT do. These are design decisions, not omissions. Mark them clearly (e.g. "NOT:" or "✗ Out of scope:").

4. PARAMETERS TABLE: Any configurable value gets a table: name | type | default | valid range | description.

5. DEPENDENCIES: Document how this system interacts with others. What does it read? Write? Emit? Receive?

6. EDGE CASES: Always document non-obvious situations. Format: Situation | Expected behavior | Notes.

7. DEFINITION OF DONE: Every document ends with clear criteria for when this design is complete and implementation can be considered finished.

8. COMPLETENESS: Generate a COMPLETE document. Never truncate. Every section must be fully developed with real, specific content based on the project context. No placeholders like [TBD] or [Add content here]. Write actual content for every section.`;

// ── RAG search ────────────────────────────────────────────────────────────────

async function searchKnowledgeBase(query: string, genre: string | null): Promise<string> {
  try {
    const embedding = await generateEmbedding(query);
    const supabase = createServerClient();
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: embedding,
      match_threshold: 0.65,
      match_count: 8,
      filter_genre: genre,
    });
    if (error || !data || data.length === 0) return "";
    const excerpts = (data as { content: string }[]).map((c) => c.content).join("\n---\n");
    return (
      "\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
      "KNOWLEDGE BASE CONTEXT (use to inform the document)\n" +
      "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n" +
      excerpts +
      "\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    );
  } catch {
    return "";
  }
}

// ── System prompt builder (for non-Full GDD single-step docs) ─────────────────

function buildDocumentSystemPrompt(
  project: ProjectContext | null,
  docType: string,
  aesthetic: string,
  audience: string,
  language: string,
  notes: string
): string {
  const genreSections = getGenreSections(project?.genre);
  const docInstruction = DOC_TYPE_INSTRUCTIONS[docType] ?? DOC_TYPE_INSTRUCTIONS["Full GDD"];
  const aestheticInstruction = AESTHETIC_INSTRUCTIONS[aesthetic] ?? AESTHETIC_INSTRUCTIONS["Professional Studio"];
  const audienceInstruction = AUDIENCE_INSTRUCTIONS[audience] ?? AUDIENCE_INSTRUCTIONS["Game Designers"];
  const languageInstruction = getLanguageInstruction(language);

  const projectBlock = project?.name
    ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PROJECT CONTEXT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${project.name ? `Name: ${project.name}` : ""}
${project.genre ? `Genre: ${project.genre}` : ""}
${project.platform ? `Platform: ${project.platform}` : ""}
${project.target ? `Target audience: ${project.target}` : ""}
${project.references ? `References: ${project.references}` : ""}
${project.pillars ? `Design pillars: ${project.pillars}` : ""}
${project.notes ? `Notes: ${project.notes}` : ""}
${project.decisions ? `Key decisions: ${project.decisions}` : ""}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
    : "";

  const notesBlock = notes.trim()
    ? `\n\nADDITIONAL FOCUS FROM USER:\n${notes.trim()}`
    : "";

  const genreBlock = genreSections
    ? `\n\nGENRE-SPECIFIC SECTIONS TO INCLUDE (in addition to universal sections):${genreSections}`
    : "";

  return `You are CoreLoop AI generating a professional game design document. You are a senior game designer with 20+ years of experience. Your output will be used directly by a development team.

DOCUMENT TYPE: ${docType}
${docInstruction}

${aestheticInstruction}

${audienceInstruction}

UNIVERSAL SECTIONS — always include these, adapted to genre and audience:
- Game overview (concept, genre, platform, target audience)
- Core fantasy (the emotional experience — what makes this feel good to play)
- Design pillars (3–5 named pillars with brief descriptions)
- Core loop (the moment-to-moment play loop)
- Player experience goals (what players should feel, think, remember)
${genreBlock}
${projectBlock}
${notesBlock}
${FORMATTING_PRINCIPLES}
${ROLE_BLOCKS_INSTRUCTION}
${languageInstruction}

OUTPUT FORMAT:
- Use markdown with clear # and ## headers
- Use tables where they add clarity
- Start the document with a clean title — no preamble, no meta-commentary
- Do not add any text about this being AI-generated
- Do not truncate — write every section fully`;
}

// ── Section prompt builder (for multi-step Full GDD) ─────────────────────────

function buildSectionSystemPrompt(
  project: ProjectContext | null,
  section: string,
  allSections: string[],
  aesthetic: string,
  audience: string,
  language: string
): string {
  const aestheticInstruction = AESTHETIC_INSTRUCTIONS[aesthetic] ?? AESTHETIC_INSTRUCTIONS["Professional Studio"];
  const audienceInstruction = AUDIENCE_INSTRUCTIONS[audience] ?? AUDIENCE_INSTRUCTIONS["Game Designers"];
  const languageInstruction = getLanguageInstruction(language);

  const projectBlock = project?.name
    ? `
PROJECT CONTEXT:
Name: ${project.name}
${project.genre ? `Genre: ${project.genre}` : ""}
${project.platform ? `Platform: ${project.platform}` : ""}
${project.target ? `Target audience: ${project.target}` : ""}
${project.references ? `References: ${project.references}` : ""}
${project.pillars ? `Design pillars: ${project.pillars}` : ""}
${project.notes ? `Notes: ${project.notes}` : ""}
${project.decisions ? `Key decisions: ${project.decisions}` : ""}`
    : "";

  return `You are CoreLoop AI writing a single section of a Full Game Design Document.

SECTION TO WRITE: "${section}"
ALL SECTIONS IN THIS DOCUMENT: ${allSections.join(", ")}

${aestheticInstruction}

${audienceInstruction}

${projectBlock}

${ROLE_BLOCKS_INSTRUCTION}

SECTION RULES:
- Start your output with the markdown header for this section (## ${section})
- Write ONLY this section — do not write other sections
- Write it completely — no truncation, no "see other sections" references
- Use concrete parameter values (e.g. moveSpeed: 3.5, not "adjust as needed")
- Use tables for parameters, states, and edge cases
- If this is "Document Version History": create a version table with v1.0 as the initial entry and today's date
- If this is "Accessibility Options": list concrete options (color blind modes, subtitle sizes, input remapping, etc.)
- If key details are undefined, write "To be defined in next milestone" — never skip the section
- Never compare to other games — write only about THIS game
- Never add meta-commentary about AI generation
${languageInstruction}`;
}

// ── Default section list (fallback if outline call fails) ────────────────────

function getDefaultGDDSections(genre?: string): string[] {
  const base = [
    "Game Overview",
    "Core Fantasy",
    "Design Pillars",
    "Core Loop",
    "Player Experience Goals",
  ];

  const genreSpecific: Record<string, string[]> = {
    Metroidvania: ["Ability Map and Gating", "World Structure and Zones", "Backtracking Design", "Boss Progression", "Map Philosophy"],
    Roguelike: ["Run Structure", "Meta-Progression System", "Build Diversity and Synergies", "Death Loop Design", "Item and Ability Pool"],
    RPG: ["Stat System and Combat", "Progression Curve", "Narrative Structure", "Economy Design", "Quest Structure"],
    "F2P Mobile": ["Session Design", "Retention Mechanics", "Monetization Touchpoints", "Currency Design", "Energy System"],
    Platformer: ["Movement Abilities and Feel", "Level Design Philosophy", "Difficulty Curve", "Checkpoint Design"],
    Survival: ["Resource Loop", "Threat Escalation", "Base Building Systems", "Day/Night Cycle Design"],
    Horror: ["Fear Design", "Resource Scarcity", "Enemy Design Philosophy", "Atmosphere and Sound Design"],
    Puzzle: ["Mechanic Introduction Curve", "Puzzle Dependency Map", "Difficulty Graduation", "Hint System"],
    Strategy: ["Win Conditions", "Faction and Unit Design", "Economy and Resource Management", "Pacing and Session Length"],
  };

  const genreSecs = genre
    ? (genreSpecific[genre] ?? genreSpecific[Object.keys(genreSpecific).find(k => k.toLowerCase() === genre.toLowerCase()) ?? ""] ?? [])
    : [];

  return [...base, ...genreSecs, ...REQUIRED_GDD_SECTIONS];
}

// ── Multi-step Full GDD generation ───────────────────────────────────────────

async function generateGDDMultiStep(
  client: Anthropic,
  project: ProjectContext | null,
  aesthetic: string,
  audience: string,
  language: string,
  notes: string,
  ragContext: string,
  controller: ReadableStreamDefaultController,
  encoder: TextEncoder
): Promise<void> {
  // Signal outline phase start
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", phase: "outline", message: "Building document structure..." })}\n\n`));

  // Step 1: Get outline as JSON array of section names
  const genre = project?.genre ?? "general";
  const genreSectionNames = getDefaultGDDSections(project?.genre)
    .filter(s => !REQUIRED_GDD_SECTIONS.includes(s))
    .join(", ");

  const outlineRes = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 800,
    system: `You are a game design expert. Return ONLY a valid JSON array of section name strings for a complete Full GDD. No markdown fences, no explanation — only the raw JSON array. Example: ["Game Overview", "Core Fantasy", "Design Pillars"]`,
    messages: [
      {
        role: "user",
        content: `List all section names for a Full GDD for a ${genre} game${project?.name ? ` called "${project.name}"` : ""}. ` +
          `Include: universal sections (Game Overview, Core Fantasy, Design Pillars, Core Loop, Player Experience Goals), ` +
          `genre-specific sections (${genreSectionNames}), ` +
          `and ALWAYS include these required sections at the end: ${REQUIRED_GDD_SECTIONS.join(", ")}.`,
      },
    ],
  });

  let sections: string[] = [];
  try {
    const rawText = outlineRes.content.find(c => c.type === "text");
    const text = rawText?.type === "text" ? rawText.text.trim() : "";
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(text);
    if (Array.isArray(parsed) && parsed.length > 0) sections = parsed as string[];
  } catch {
    // fallback
  }

  if (sections.length === 0) {
    sections = getDefaultGDDSections(project?.genre);
  }

  // Ensure all required sections are present
  for (const req of REQUIRED_GDD_SECTIONS) {
    if (!sections.some(s => s.toLowerCase() === req.toLowerCase())) {
      sections.push(req);
    }
  }

  // Signal outline complete
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", phase: "sections_ready", total: sections.length })}\n\n`));

  // Stream document title first
  const docTitle = project?.name
    ? `# ${project.name} — Game Design Document\n\n`
    : `# Game Design Document\n\n`;
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: docTitle })}\n\n`));

  // Step 2: Generate each section sequentially, streaming to client
  const gameName = project?.name ? `"${project.name}"` : "the game";
  const genreCtx = project?.genre ? ` (${project.genre})` : "";

  for (const [sectionIndex, section] of sections.entries()) {
    // Signal which section we're starting
    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "progress", phase: "section", message: section, index: sectionIndex + 1, total: sections.length })}\n\n`));
    const sectionSysPrompt =
      buildSectionSystemPrompt(project, section, sections, aesthetic, audience, language) +
      ragContext;

    const sectionUserMsg =
      `Write the complete "${section}" section for ${gameName}${genreCtx}.` +
      (notes ? ` Additional focus: ${notes}` : "");

    const sectionStream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 4000,
      system: sectionSysPrompt,
      messages: [{ role: "user", content: sectionUserMsg }],
    });

    for await (const chunk of sectionStream) {
      if (
        chunk.type === "content_block_delta" &&
        chunk.delta.type === "text_delta"
      ) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`)
        );
      }
    }

    // Ensure sections are separated
    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: "\n\n" })}\n\n`));
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  try {
    const { apiKey, project, docType, aesthetic, audience, language, notes } = await req.json();

    if (!apiKey || !apiKey.startsWith("sk-ant-")) {
      return new Response(JSON.stringify({ error: "Invalid API key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const ragQuery = [
      project?.name ?? "",
      project?.genre ?? "",
      docType ?? "",
      notes ?? "",
    ]
      .filter(Boolean)
      .join(" ");

    const ragContext = ragQuery
      ? await searchKnowledgeBase(ragQuery, project?.genre ?? null)
      : "";

    const client = new Anthropic({ apiKey });
    const encoder = new TextEncoder();

    const isFullGDD = (docType ?? "Full GDD") === "Full GDD";

    const readable = new ReadableStream({
      async start(controller) {
        try {
          if (isFullGDD) {
            await generateGDDMultiStep(
              client,
              project ?? null,
              aesthetic ?? "Professional Studio",
              audience ?? "Game Designers",
              language ?? "English",
              notes ?? "",
              ragContext,
              controller,
              encoder
            );
          } else {
            const systemPrompt =
              buildDocumentSystemPrompt(
                project ?? null,
                docType ?? "Full GDD",
                aesthetic ?? "Professional Studio",
                audience ?? "Game Designers",
                language ?? "English",
                notes ?? ""
              ) + ragContext;

            const userMessage = project?.name
              ? `Generate a ${docType} for "${project.name}", a ${project.genre || "game"} project.${notes ? ` Focus: ${notes}` : ""}`
              : `Generate a ${docType}.${notes ? ` Focus: ${notes}` : ""}`;

            const stream = client.messages.stream({
              model: "claude-sonnet-4-6",
              max_tokens: 16000,
              system: systemPrompt,
              messages: [{ role: "user", content: userMessage }],
            });

            for await (const chunk of stream) {
              if (
                chunk.type === "content_block_delta" &&
                chunk.delta.type === "text_delta"
              ) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ text: chunk.delta.text })}\n\n`)
                );
              }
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
