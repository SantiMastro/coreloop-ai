"use client";

import { useState } from "react";
import { Project } from "@/lib/types";
import { getApiKey } from "@/lib/storage";

const DOC_TYPES = [
  "Full GDD",
  "One-Pager / Pitch Document",
  "Systems Design Document",
  "Level Design Document",
  "Economy Design Document",
  "Narrative Design Document",
];

const AESTHETICS = [
  "Professional Studio",
  "Technical Spec",
  "Indie Dev",
  "Pitch Document",
  "Academic",
];

const AUDIENCES = [
  "Game Designers",
  "Programmers / Technical Team",
  "Artists / Art Direction",
  "Producers / Stakeholders",
  "Investors / Publishers",
  "Full Team",
];

const LANGUAGES = ["English", "Spanish", "Portuguese", "French", "German"];

interface DocumentGeneratorModalProps {
  project: Project | null;
  onClose: () => void;
  onGenerated: (markdown: string, title: string) => void;
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-400 mb-2">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm rounded-lg px-3 py-2.5 focus:outline-none focus:border-violet-500 transition-colors"
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

interface ProgressState {
  phase: "idle" | "analyzing" | "outline" | "section" | "done";
  message: string;
  index: number;
  total: number;
}

export default function DocumentGeneratorModal({
  project,
  onClose,
  onGenerated,
}: DocumentGeneratorModalProps) {
  const [docType, setDocType] = useState("Full GDD");
  const [aesthetic, setAesthetic] = useState("Professional Studio");
  const [audience, setAudience] = useState("Game Designers");
  const [language, setLanguage] = useState("English");
  const [notes, setNotes] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressState>({
    phase: "idle", message: "", index: 0, total: 0,
  });

  const isFullGDD = docType === "Full GDD";

  async function handleGenerate() {
    const apiKey = getApiKey();
    if (!apiKey) {
      setError("No API key found. Please set your API key first.");
      return;
    }

    setIsGenerating(true);
    setError(null);
    setProgress({ phase: "analyzing", message: "Analyzing project context...", index: 0, total: 0 });

    try {
      const res = await fetch("/api/generate-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, project, docType, aesthetic, audience, language, notes }),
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

            if (parsed.error) {
              setError(parsed.error);
              return;
            }

            // Handle progress events
            if (parsed.type === "progress") {
              if (parsed.phase === "outline") {
                setProgress({ phase: "outline", message: "Building document structure...", index: 0, total: 0 });
              } else if (parsed.phase === "sections_ready") {
                setProgress(prev => ({ ...prev, phase: "section", total: parsed.total }));
              } else if (parsed.phase === "section") {
                setProgress({
                  phase: "section",
                  message: `Writing: ${parsed.message}`,
                  index: parsed.index,
                  total: parsed.total,
                });
              }
              continue;
            }

            if (parsed.text) accumulated += parsed.text;
          } catch { /* ignore */ }
        }
      }

      const title = project?.name
        ? `${project.name} — ${docType}`
        : docType;
      onGenerated(accumulated, title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsGenerating(false);
      setProgress({ phase: "idle", message: "", index: 0, total: 0 });
    }
  }

  const progressPercent = progress.total > 0
    ? Math.round((progress.index / progress.total) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Generate Document</h2>
            {project && (
              <p className="text-xs text-zinc-500 mt-0.5">
                {project.name}{project.genre ? ` — ${project.genre}` : ""}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            disabled={isGenerating}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors disabled:opacity-40"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4 overflow-y-auto flex-1">
          <SelectField label="Document Type" value={docType} onChange={setDocType} options={DOC_TYPES} />
          <SelectField label="Audience" value={audience} onChange={setAudience} options={AUDIENCES} />

          {/* Aesthetic — pill buttons */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-2">Aesthetic</label>
            <div className="flex flex-wrap gap-2">
              {AESTHETICS.map((a) => (
                <button
                  key={a}
                  onClick={() => setAesthetic(a)}
                  className={`text-xs py-1.5 px-3 rounded-lg border transition-colors ${
                    aesthetic === a
                      ? "bg-violet-600/20 border-violet-500 text-violet-300"
                      : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:border-zinc-600"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <SelectField label="Language" value={language} onChange={setLanguage} options={LANGUAGES} />

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-2">
              Additional Focus <span className="text-zinc-600">(optional)</span>
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder='e.g. "Focus on the combat system" or "Include economy tables"'
              rows={3}
              className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm rounded-lg px-3 py-2.5 placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors resize-none"
            />
          </div>

          {/* Progress indicator (Full GDD only, while generating) */}
          {isGenerating && isFullGDD && (
            <div className="rounded-lg border border-zinc-700 bg-zinc-800/50 px-4 py-3 space-y-2">
              <div className="flex items-center gap-2">
                <svg className="w-3.5 h-3.5 text-violet-400 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
                <span className="text-xs text-zinc-300">
                  {progress.phase === "analyzing" && "Analyzing project context..."}
                  {progress.phase === "outline" && "Building document structure..."}
                  {progress.phase === "section" && progress.message}
                  {progress.phase === "idle" && "Starting..."}
                </span>
                {progress.total > 0 && (
                  <span className="ml-auto text-xs text-zinc-500 tabular-nums flex-shrink-0">
                    {progress.index}/{progress.total}
                  </span>
                )}
              </div>
              {progress.total > 0 && (
                <div className="w-full bg-zinc-700 rounded-full h-1.5">
                  <div
                    className="bg-violet-500 h-1.5 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 bg-red-900/20 border border-red-900/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 flex gap-3 flex-shrink-0">
          <button
            onClick={onClose}
            disabled={isGenerating}
            className="flex-1 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-400 text-sm hover:text-zinc-200 hover:border-zinc-600 transition-colors disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            onClick={handleGenerate}
            disabled={isGenerating}
            className="flex-1 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            {isGenerating ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
                Generating...
              </>
            ) : (
              "Generate"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
