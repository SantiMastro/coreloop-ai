"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import ProjectModal from "./ProjectModal";
import { Project } from "@/lib/types";
import { getAllChats, getAllProjects, getApiKey, deleteChat, addDocumentToProject } from "@/lib/storage";

// ── Tool definitions ──────────────────────────────────────────────────────────

type ToolId = "core-loop" | "economy" | "boss" | "quest" | "level-brief";

interface ToolDef {
  id: ToolId;
  name: string;
  description: string;
  endpoint: string;
  icon: React.ReactNode;
}

const TOOLS: ToolDef[] = [
  {
    id: "core-loop",
    name: "Core Loop Designer",
    description: "Define your game's moment-to-moment loop and get a complete analysis with second-order effects, balance risks, and recommendations.",
    endpoint: "/api/tools/core-loop",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
      </svg>
    ),
  },
  {
    id: "economy",
    name: "Economy Builder",
    description: "Map your currency systems, faucets, and sinks. Get balance targets, inflation risk assessment, and monetization recommendations.",
    endpoint: "/api/tools/economy",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: "boss",
    name: "Boss Designer",
    description: "Design multi-phase boss encounters with full attack catalogs, telegraphs, arena layouts, and implementation notes.",
    endpoint: "/api/tools/boss",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
      </svg>
    ),
  },
  {
    id: "quest",
    name: "Quest Generator",
    description: "Generate complete quest designs with objectives, dialogue hooks, failure states, and rewards tailored to your game's context.",
    endpoint: "/api/tools/quest",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
      </svg>
    ),
  },
  {
    id: "level-brief",
    name: "Level Design Brief",
    description: "Generate a full level design brief with room-by-room flow, teaching sequence, pacing chart, enemy placement, and set pieces.",
    endpoint: "/api/tools/level-brief",
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
      </svg>
    ),
  },
];

// ── Markdown renderer ─────────────────────────────────────────────────────────

function renderMarkdown(text: string): string {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, _lang, code) =>
    `<pre><code>${code.trim()}</code></pre>`
  );
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  html = html.replace(/^---$/gm, "<hr>");
  html = html.replace(/((?:^[ \t]*[-*+] .+\n?)+)/gm, (block) => {
    const items = block.trim().split("\n")
      .map(line => `<li>${line.replace(/^[ \t]*[-*+] /, "").trim()}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  });
  html = html.replace(/((?:^[ \t]*\d+\. .+\n?)+)/gm, (block) => {
    const items = block.trim().split("\n")
      .map(line => `<li>${line.replace(/^[ \t]*\d+\. /, "").trim()}</li>`)
      .join("");
    return `<ol>${items}</ol>`;
  });

  const blockTags = /^(<h[1-4]|<ul|<ol|<li|<pre|<blockquote|<hr)/;
  const lines = html.split("\n");
  const result: string[] = [];
  let inParagraph = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") {
      if (inParagraph) { result.push("</p>"); inParagraph = false; }
    } else if (blockTags.test(trimmed)) {
      if (inParagraph) { result.push("</p>"); inParagraph = false; }
      result.push(trimmed);
    } else {
      if (!inParagraph) { result.push("<p>"); inParagraph = true; }
      result.push(trimmed);
    }
  }
  if (inParagraph) result.push("</p>");
  return result.join("\n");
}

// ── Input components ──────────────────────────────────────────────────────────

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-300 mb-1">{label}</label>
      {hint && <p className="text-xs text-zinc-600 mb-1.5">{hint}</p>}
      {children}
    </div>
  );
}

const inputCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 transition-colors";
const selectCls = "w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-violet-500 transition-colors";

// ── Tool forms ────────────────────────────────────────────────────────────────

function CoreLoopForm({ onSubmit, disabled }: { onSubmit: (data: Record<string, unknown>) => void; disabled: boolean }) {
  const [playerAction, setPlayerAction] = useState("");
  const [immediateReward, setImmediateReward] = useState("");
  const [progressionHook, setProgressionHook] = useState("");
  const [sessionEndTrigger, setSessionEndTrigger] = useState("");
  const [reengagementHook, setReengagementHook] = useState("");

  return (
    <div className="space-y-4">
      <Field label="Player action" hint="What does the player DO moment-to-moment?">
        <input value={playerAction} onChange={e => setPlayerAction(e.target.value)} placeholder="e.g. Explore rooms and defeat enemies" className={inputCls} />
      </Field>
      <Field label="Immediate reward" hint="What happens right after the action?">
        <input value={immediateReward} onChange={e => setImmediateReward(e.target.value)} placeholder="e.g. Gain currency, unlock doors, level up" className={inputCls} />
      </Field>
      <Field label="Progression hook" hint="Why do they keep playing?">
        <input value={progressionHook} onChange={e => setProgressionHook(e.target.value)} placeholder="e.g. New abilities, harder challenges, story reveals" className={inputCls} />
      </Field>
      <Field label="Session end trigger" hint="What ends a natural session?">
        <input value={sessionEndTrigger} onChange={e => setSessionEndTrigger(e.target.value)} placeholder="e.g. Death, completed area, achieved goal" className={inputCls} />
      </Field>
      <Field label="Re-engagement hook" hint="What brings them back?">
        <input value={reengagementHook} onChange={e => setReengagementHook(e.target.value)} placeholder="e.g. Cliffhanger, daily rewards, unfinished goal" className={inputCls} />
      </Field>
      <button
        onClick={() => onSubmit({ playerAction, immediateReward, progressionHook, sessionEndTrigger, reengagementHook })}
        disabled={disabled || !playerAction.trim()}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
      >
        Design My Core Loop
      </button>
    </div>
  );
}

function EconomyForm({ onSubmit, disabled }: { onSubmit: (data: Record<string, unknown>) => void; disabled: boolean }) {
  const [primaryCurrency, setPrimaryCurrency] = useState("");
  const [secondaryCurrency, setSecondaryCurrency] = useState("");
  const [sinks, setSinks] = useState("");
  const [faucets, setFaucets] = useState("");
  const [hasPremium, setHasPremium] = useState(false);
  const [monetizationModel, setMonetizationModel] = useState("Premium");

  return (
    <div className="space-y-4">
      <Field label="Primary currency" hint="Name + how it's earned">
        <input value={primaryCurrency} onChange={e => setPrimaryCurrency(e.target.value)} placeholder="e.g. Gold — earned by defeating enemies" className={inputCls} />
      </Field>
      <Field label="Secondary currency" hint="Optional">
        <input value={secondaryCurrency} onChange={e => setSecondaryCurrency(e.target.value)} placeholder="e.g. Gems — earned through exploration" className={inputCls} />
      </Field>
      <Field label="Main sinks" hint="What do players spend currency on?">
        <textarea value={sinks} onChange={e => setSinks(e.target.value)} placeholder="e.g. Upgrades, equipment, skill unlocks, cosmetics" rows={2} className={`${inputCls} resize-none`} />
      </Field>
      <Field label="Faucets" hint="All ways to earn currency">
        <textarea value={faucets} onChange={e => setFaucets(e.target.value)} placeholder="e.g. Combat, quests, exploration, daily login, crafting" rows={2} className={`${inputCls} resize-none`} />
      </Field>
      <div className="flex items-center gap-3">
        <Field label="Monetization model">
          <select value={monetizationModel} onChange={e => setMonetizationModel(e.target.value)} className={selectCls}>
            {["F2P", "Premium", "Hybrid", "Subscription", "Buy-to-play + DLC"].map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </Field>
        <div className="flex items-center gap-2 pt-5">
          <input type="checkbox" id="premium-cb" checked={hasPremium} onChange={e => setHasPremium(e.target.checked)} className="w-4 h-4 accent-violet-500" />
          <label htmlFor="premium-cb" className="text-xs text-zinc-400 whitespace-nowrap">Premium currency</label>
        </div>
      </div>
      <button
        onClick={() => onSubmit({ primaryCurrency, secondaryCurrency, sinks, faucets, hasPremium, monetizationModel })}
        disabled={disabled || !primaryCurrency.trim()}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
      >
        Build Economy
      </button>
    </div>
  );
}

function BossForm({ onSubmit, disabled }: { onSubmit: (data: Record<string, unknown>) => void; disabled: boolean }) {
  const [bossName, setBossName] = useState("");
  const [bossRole, setBossRole] = useState("");
  const [phaseCount, setPhaseCount] = useState("2");
  const [attackTypes, setAttackTypes] = useState<string[]>([]);
  const [difficultyPosition, setDifficultyPosition] = useState("Mid-game");
  const [requiredAbility, setRequiredAbility] = useState("");
  const [uniqueMechanic, setUniqueMechanic] = useState("");

  const ATTACK_TYPES = ["Melee", "Ranged", "AOE", "Summons", "Movement", "Environmental"];

  function toggleAttack(t: string) {
    setAttackTypes(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Boss name">
          <input value={bossName} onChange={e => setBossName(e.target.value)} placeholder="e.g. The Keeper" className={inputCls} />
        </Field>
        <Field label="Phases">
          <select value={phaseCount} onChange={e => setPhaseCount(e.target.value)} className={selectCls}>
            {["1", "2", "3"].map(n => <option key={n} value={n}>{n} phase{n !== "1" ? "s" : ""}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Role in story">
        <input value={bossRole} onChange={e => setBossRole(e.target.value)} placeholder="e.g. Guardian of the first seal, corrupted mentor" className={inputCls} />
      </Field>
      <Field label="Attack types">
        <div className="flex flex-wrap gap-2">
          {ATTACK_TYPES.map(t => (
            <button
              key={t}
              type="button"
              onClick={() => toggleAttack(t)}
              className={`text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                attackTypes.includes(t)
                  ? "bg-violet-600/20 border-violet-500 text-violet-300"
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Difficulty position">
          <select value={difficultyPosition} onChange={e => setDifficultyPosition(e.target.value)} className={selectCls}>
            {["Early game", "Mid-game", "Late game", "Final boss"].map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Required ability to reach">
          <input value={requiredAbility} onChange={e => setRequiredAbility(e.target.value)} placeholder="e.g. Double jump" className={inputCls} />
        </Field>
      </div>
      <Field label="Unique mechanic" hint="Optional">
        <input value={uniqueMechanic} onChange={e => setUniqueMechanic(e.target.value)} placeholder="e.g. Players must reflect projectiles back" className={inputCls} />
      </Field>
      <button
        onClick={() => onSubmit({ bossName, bossRole, phaseCount, attackTypes, difficultyPosition, requiredAbility, uniqueMechanic })}
        disabled={disabled || !bossName.trim()}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
      >
        Design This Boss
      </button>
    </div>
  );
}

function QuestForm({ onSubmit, disabled }: { onSubmit: (data: Record<string, unknown>) => void; disabled: boolean }) {
  const [questType, setQuestType] = useState("Side");
  const [questGiver, setQuestGiver] = useState("");
  const [coreAction, setCoreAction] = useState("Kill");
  const [rewardType, setRewardType] = useState("XP + Item");
  const [estimatedLength, setEstimatedLength] = useState("15min");
  const [specialMechanic, setSpecialMechanic] = useState("");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quest type">
          <select value={questType} onChange={e => setQuestType(e.target.value)} className={selectCls}>
            {["Main story", "Side", "Daily", "Faction", "Tutorial", "World"].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Core action">
          <select value={coreAction} onChange={e => setCoreAction(e.target.value)} className={selectCls}>
            {["Kill", "Collect", "Escort", "Explore", "Craft", "Deliver", "Investigate", "Protect", "Solve"].map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Quest giver">
        <input value={questGiver} onChange={e => setQuestGiver(e.target.value)} placeholder="e.g. Village elder NPC, or 'Discovered on a note'" className={inputCls} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Reward type">
          <select value={rewardType} onChange={e => setRewardType(e.target.value)} className={selectCls}>
            {["XP + Item", "Currency", "Story unlock", "Relationship", "Ability", "Cosmetic"].map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Estimated length">
          <select value={estimatedLength} onChange={e => setEstimatedLength(e.target.value)} className={selectCls}>
            {["5min", "15min", "30min", "1hr+"].map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Special mechanic" hint="Optional">
        <input value={specialMechanic} onChange={e => setSpecialMechanic(e.target.value)} placeholder="e.g. Timed, requires stealth, has moral choice" className={inputCls} />
      </Field>
      <button
        onClick={() => onSubmit({ questType, questGiver, coreAction, rewardType, estimatedLength, specialMechanic })}
        disabled={disabled || !questGiver.trim()}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
      >
        Generate Quest
      </button>
    </div>
  );
}

function LevelBriefForm({ onSubmit, disabled }: { onSubmit: (data: Record<string, unknown>) => void; disabled: boolean }) {
  const [levelName, setLevelName] = useState("");
  const [levelPosition, setLevelPosition] = useState("");
  const [primaryMechanic, setPrimaryMechanic] = useState("");
  const [secondaryMechanic, setSecondaryMechanic] = useState("");
  const [enemyTypes, setEnemyTypes] = useState("");
  const [hazards, setHazards] = useState("");
  const [mood, setMood] = useState("");
  const [estimatedPlaytime, setEstimatedPlaytime] = useState("5-10 min");
  const [setPieces, setSetPieces] = useState("");

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level name">
          <input value={levelName} onChange={e => setLevelName(e.target.value)} placeholder="e.g. The Sunken Temple" className={inputCls} />
        </Field>
        <Field label="Position in game">
          <input value={levelPosition} onChange={e => setLevelPosition(e.target.value)} placeholder="e.g. World 2-3, Act 1 finale" className={inputCls} />
        </Field>
      </div>
      <Field label="Primary mechanic introduced">
        <input value={primaryMechanic} onChange={e => setPrimaryMechanic(e.target.value)} placeholder="e.g. Wall jumping, water physics" className={inputCls} />
      </Field>
      <Field label="Secondary mechanic" hint="Optional">
        <input value={secondaryMechanic} onChange={e => setSecondaryMechanic(e.target.value)} placeholder="e.g. Pressure plates" className={inputCls} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Enemy types">
          <input value={enemyTypes} onChange={e => setEnemyTypes(e.target.value)} placeholder="e.g. Patrol guards, spitters" className={inputCls} />
        </Field>
        <Field label="Hazards">
          <input value={hazards} onChange={e => setHazards(e.target.value)} placeholder="e.g. Spikes, rising water" className={inputCls} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mood / atmosphere">
          <input value={mood} onChange={e => setMood(e.target.value)} placeholder="e.g. Tense, mysterious" className={inputCls} />
        </Field>
        <Field label="Estimated playtime">
          <select value={estimatedPlaytime} onChange={e => setEstimatedPlaytime(e.target.value)} className={selectCls}>
            {["2-3 min", "5-10 min", "10-15 min", "15-20 min", "20+ min"].map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Required set pieces" hint="Optional">
        <input value={setPieces} onChange={e => setSetPieces(e.target.value)} placeholder="e.g. Bridge collapse, boss intro cutscene" className={inputCls} />
      </Field>
      <button
        onClick={() => onSubmit({ levelName, levelPosition, primaryMechanic, secondaryMechanic, enemyTypes, hazards, mood, estimatedPlaytime, setPieces })}
        disabled={disabled || !levelName.trim() || !primaryMechanic.trim()}
        className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
      >
        Generate Brief
      </button>
    </div>
  );
}

// ── Tool grid card ────────────────────────────────────────────────────────────

function ToolCard({ tool, onOpen }: { tool: ToolDef; onOpen: () => void }) {
  return (
    <div className="group bg-zinc-900 border border-zinc-800 rounded-xl p-5 hover:border-zinc-700 transition-colors flex flex-col gap-3">
      <div className="w-10 h-10 rounded-lg bg-violet-600/10 border border-violet-800/40 flex items-center justify-center text-violet-400">
        {tool.icon}
      </div>
      <div className="flex-1">
        <h3 className="text-sm font-semibold text-zinc-100 mb-1">{tool.name}</h3>
        <p className="text-xs text-zinc-500 leading-relaxed">{tool.description}</p>
      </div>
      <button
        onClick={onOpen}
        className="self-start flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-violet-400 hover:text-violet-300 hover:bg-violet-950/30 border border-violet-800/50 transition-colors"
      >
        Open
        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
        </svg>
      </button>
    </div>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function ToolsScreen() {
  const router = useRouter();
  const [chats, setChats] = useState(getAllChats());
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [modalProject, setModalProject] = useState<Project | "new" | null>(null);

  const [result, setResult] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  useEffect(() => {
    const ps = getAllProjects();
    setProjects(ps);
    if (ps.length > 0) setSelectedProject(ps[0]);
  }, []);

  const currentTool = TOOLS.find(t => t.id === activeTool);

  const handleGenerate = useCallback(async (formData: Record<string, unknown>) => {
    const apiKey = getApiKey();
    if (!apiKey) { setError("No API key found."); return; }
    if (!currentTool) return;

    setIsGenerating(true);
    setError(null);
    setResult("");

    try {
      const res = await fetch(currentTool.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, project: selectedProject, ...formData }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        setError(err.error ?? "Generation failed");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (data === "[DONE]") break;
          try {
            const parsed = JSON.parse(data);
            if (parsed.error) { setError(parsed.error); return; }
            if (parsed.text) { accumulated += parsed.text; setResult(accumulated); }
          } catch { /* ignore */ }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsGenerating(false);
    }
  }, [currentTool, selectedProject]);

  async function handleSave() {
    if (!result || !currentTool) return;
    setSaving(true);
    try {
      const title = selectedProject
        ? `${selectedProject.name} — ${currentTool.name}`
        : currentTool.name;
      const fd = new FormData();
      fd.append("file", new Blob([result], { type: "text/plain" }), `${title}.txt`);
      fd.append("title", title);
      fd.append("genre", selectedProject?.genre ?? "");
      fd.append("doc_type", "user_upload");

      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (selectedProject?.id && data?.id) {
          addDocumentToProject(selectedProject.id, {
            id: data.id,
            title,
            doc_type: "user_upload",
            created_at: new Date().toISOString(),
          });
        }
        setSaveToast(selectedProject ? "Saved to project and library" : "Saved to library");
        setTimeout(() => setSaveToast(null), 3000);
      } else {
        setSaveToast("Save failed");
        setTimeout(() => setSaveToast(null), 3000);
      }
    } catch {
      setSaveToast("Save failed");
      setTimeout(() => setSaveToast(null), 3000);
    } finally {
      setSaving(false);
    }
  }

  function handleDeleteChat(id: string) {
    deleteChat(id);
    setChats(getAllChats());
  }

  function handleProjectSaved(project: Project) {
    setModalProject(null);
    const updated = getAllProjects();
    setProjects(updated);
  }

  function handleDeleteProject(id: string) {
    setProjects(getAllProjects());
  }

  return (
    <>
      <div className="flex h-full">
        <Sidebar
          chats={chats}
          projects={projects}
          activeChatId={null}
          onSelectChat={() => router.push("/")}
          onNewChat={() => router.push("/")}
          onDeleteChat={handleDeleteChat}
          onNewProject={() => setModalProject("new")}
          onEditProject={p => setModalProject(p)}
          onDeleteProject={handleDeleteProject}
          onApiKeyCleared={() => router.push("/")}
          onToggleFavorite={() => {}}
        />

        <main className="flex-1 flex flex-col bg-zinc-950 min-w-0 overflow-hidden">
          {/* Header */}
          <div className="border-b border-zinc-800 px-6 py-4 flex-shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {activeTool && (
                <button
                  onClick={() => { setActiveTool(null); setResult(""); setError(null); }}
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                  </svg>
                </button>
              )}
              <div>
                <h1 className="text-lg font-semibold text-zinc-100">
                  {activeTool ? currentTool?.name : "Design Tools"}
                </h1>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {activeTool ? currentTool?.description : "AI-powered design utilities for game creators"}
                </p>
              </div>
            </div>

            {/* Project selector */}
            {projects.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-600">Project context:</span>
                <select
                  value={selectedProject?.id ?? ""}
                  onChange={e => {
                    const p = projects.find(p => p.id === e.target.value) ?? null;
                    setSelectedProject(p);
                  }}
                  className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-violet-500"
                >
                  <option value="">General / No project</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto">
            {!activeTool ? (
              /* Tool grid */
              <div className="px-6 py-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl">
                  {TOOLS.map(tool => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      onOpen={() => { setActiveTool(tool.id); setResult(""); setError(null); }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              /* Tool view: form + result */
              <div className="flex h-full min-h-0">
                {/* Form panel */}
                <div className="w-80 flex-shrink-0 border-r border-zinc-800 overflow-y-auto px-5 py-5">
                  <div className="flex items-center gap-2 mb-5">
                    <div className="w-7 h-7 rounded-lg bg-violet-600/10 border border-violet-800/40 flex items-center justify-center text-violet-400 flex-shrink-0">
                      {currentTool?.icon}
                    </div>
                    <span className="text-sm font-medium text-zinc-200">{currentTool?.name}</span>
                  </div>

                  {activeTool === "core-loop" && <CoreLoopForm onSubmit={handleGenerate} disabled={isGenerating} />}
                  {activeTool === "economy" && <EconomyForm onSubmit={handleGenerate} disabled={isGenerating} />}
                  {activeTool === "boss" && <BossForm onSubmit={handleGenerate} disabled={isGenerating} />}
                  {activeTool === "quest" && <QuestForm onSubmit={handleGenerate} disabled={isGenerating} />}
                  {activeTool === "level-brief" && <LevelBriefForm onSubmit={handleGenerate} disabled={isGenerating} />}

                  {error && (
                    <p className="mt-3 text-xs text-red-400 bg-red-900/20 border border-red-900/40 rounded-lg px-3 py-2">
                      {error}
                    </p>
                  )}
                </div>

                {/* Result panel */}
                <div className="flex-1 overflow-y-auto flex flex-col">
                  {!result && !isGenerating ? (
                    <div className="flex-1 flex items-center justify-center text-zinc-700 text-sm">
                      Fill in the form and click generate
                    </div>
                  ) : (
                    <div className="flex-1 px-8 py-6">
                      {isGenerating && !result && (
                        <div className="flex items-center gap-2 text-zinc-500 text-sm mb-4">
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                          </svg>
                          Generating...
                        </div>
                      )}
                      {result && (
                        <div
                          className="prose-dark text-sm"
                          dangerouslySetInnerHTML={{ __html: renderMarkdown(result) }}
                        />
                      )}
                    </div>
                  )}

                  {/* Result toolbar */}
                  {result && !isGenerating && (
                    <div className="flex-shrink-0 border-t border-zinc-800 px-6 py-3 flex items-center gap-2">
                      <button
                        onClick={() => navigator.clipboard.writeText(result)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 border border-zinc-700 transition-colors"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        Copy
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-violet-400 hover:text-violet-300 hover:bg-violet-950/30 border border-violet-800/50 disabled:opacity-50 transition-colors"
                      >
                        {saving ? (
                          <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                          </svg>
                        ) : (
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z" />
                          </svg>
                        )}
                        {selectedProject ? "Save to Project" : "Save to Library"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {modalProject !== null && (
        <ProjectModal
          project={modalProject === "new" ? null : modalProject}
          onClose={() => setModalProject(null)}
          onSaved={handleProjectSaved}
        />
      )}

      {saveToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm px-4 py-2.5 rounded-xl shadow-xl">
          {saveToast}
        </div>
      )}
    </>
  );
}
