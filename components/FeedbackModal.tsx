"use client";

import { useState } from "react";
import { Project } from "@/lib/types";
import { getApiKey } from "@/lib/storage";

const FOCUS_OPTIONS = [
  "Overall design quality",
  "Fun factor and player experience",
  "Technical feasibility",
  "Balance and economy",
  "Narrative coherence",
  "Scope and risk assessment",
];

interface FeedbackModalProps {
  project: Project | null;
  onClose: () => void;
}

function renderMarkdown(text: string): string {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, _lang, code) =>
    `<pre><code>${code.trim()}</code></pre>`
  );
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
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

  const blockTags = /^(<h[1-3]|<ul|<ol|<li|<pre|<blockquote|<hr)/;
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

export default function FeedbackModal({ project, onClose }: FeedbackModalProps) {
  const [content, setContent] = useState("");
  const [focus, setFocus] = useState(FOCUS_OPTIONS[0]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleAnalyze() {
    const apiKey = getApiKey();
    if (!apiKey) { setError("No API key found."); return; }
    if (!content.trim()) { setError("Please paste some design content to analyze."); return; }

    setIsAnalyzing(true);
    setError(null);
    setResult("");

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, content, focus, project }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        setError(err.error ?? "Analysis failed");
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
      setIsAnalyzing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">Get Expert Feedback</h2>
            {project && (
              <p className="text-xs text-zinc-500 mt-0.5">
                {project.name}{project.genre ? ` — ${project.genre}` : ""}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Input area */}
          <div className="px-6 py-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-2">Design content to analyze</label>
              <textarea
                value={content}
                onChange={(e) => { setContent(e.target.value); setError(null); }}
                placeholder="Paste your design idea, mechanic description, or document excerpt here..."
                rows={6}
                disabled={isAnalyzing}
                className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm rounded-lg px-3 py-2.5 placeholder-zinc-600 focus:outline-none focus:border-violet-500 transition-colors resize-none disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-2">Focus area</label>
              <select
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
                disabled={isAnalyzing}
                className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm rounded-lg px-3 py-2.5 focus:outline-none focus:border-violet-500 transition-colors disabled:opacity-60"
              >
                {FOCUS_OPTIONS.map(o => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            {error && (
              <p className="text-xs text-red-400 bg-red-900/20 border border-red-900/40 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              onClick={handleAnalyze}
              disabled={isAnalyzing || !content.trim()}
              className="w-full px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              {isAnalyzing ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                  </svg>
                  Analyzing...
                </>
              ) : "Analyze"}
            </button>
          </div>

          {/* Result */}
          {result && (
            <div className="px-6 pb-6">
              <div className="border-t border-zinc-800 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-medium text-zinc-400">Feedback</p>
                  <button
                    onClick={() => navigator.clipboard.writeText(result)}
                    className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors"
                  >
                    Copy
                  </button>
                </div>
                <div
                  className="prose-dark text-sm"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(result) }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
