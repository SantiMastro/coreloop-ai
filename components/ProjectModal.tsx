"use client";

import { useState, useEffect, useRef } from "react";
import { Project, ProjectAttachment } from "@/lib/types";
import { saveProject } from "@/lib/storage";

const GENRES = [
  "Action",
  "Action-Adventure",
  "RPG",
  "Metroidvania",
  "Roguelike",
  "Platformer",
  "Strategy",
  "Simulation",
  "Fighting",
  "Shooter",
  "Horror",
  "Puzzle",
  "Point and Click",
  "Visual Novel",
  "MOBA",
  "Battle Royale",
  "Survival",
  "Idle/Clicker",
  "F2P Mobile",
  "Narrative",
  "Sports/Racing",
  "Other",
];

const PLATFORMS = [
  "PC",
  "Console",
  "Mobile",
  "PC/Console",
  "PC/Mobile",
  "All Platforms",
  "Other",
];

const TARGETS = ["Casual", "Mid-core", "Hardcore", "All audiences"];

const MAX_ATTACHMENTS = 3;

interface ProjectModalProps {
  project: Project | null;
  onClose: () => void;
  onSaved: (project: Project) => void;
}

export default function ProjectModal({ project, onClose, onSaved }: ProjectModalProps) {
  const isEdit = project !== null;

  const [name, setName] = useState(project?.name ?? "");
  const [genre, setGenre] = useState(project?.genre ?? "");
  const [platform, setPlatform] = useState(project?.platform ?? "");
  const [target, setTarget] = useState(project?.target ?? "");
  const [references, setReferences] = useState(project?.references ?? "");
  const [pillars, setPillars] = useState(project?.pillars ?? "");
  const [notes, setNotes] = useState(project?.notes ?? "");
  const [decisions, setDecisions] = useState(project?.decisions ?? "");
  const [error, setError] = useState("");

  // Attachment state
  const [existingAttachments, setExistingAttachments] = useState<ProjectAttachment[]>(
    project?.attachments ?? []
  );
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const keptAttachments = existingAttachments.filter(a => !removedIds.has(a.documentId));
  const totalAttachments = keptAttachments.length + pendingFiles.length;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const remaining = MAX_ATTACHMENTS - totalAttachments;
    const toAdd = files.slice(0, remaining);
    setPendingFiles(prev => [...prev, ...toAdd]);
    // Reset input so same file can be re-selected
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePending(index: number) {
    setPendingFiles(prev => prev.filter((_, i) => i !== index));
  }

  function removeExisting(documentId: string) {
    setRemovedIds(prev => new Set([...prev, documentId]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { setError("Project name is required."); return; }
    if (!genre) { setError("Please select a genre."); return; }

    setUploading(true);
    setError("");

    const newAttachments: ProjectAttachment[] = [];

    for (const file of pendingFiles) {
      const fd = new FormData();
      fd.append("file", file, file.name);
      fd.append("title", file.name.replace(/\.[^.]+$/, ""));
      fd.append("genre", genre || "");
      fd.append("doc_type", "project_reference");

      try {
        const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
        if (res.ok) {
          const data = await res.json();
          newAttachments.push({
            documentId: data.id,
            title: file.name.replace(/\.[^.]+$/, ""),
            filename: file.name,
            uploadedAt: Date.now(),
          });
        }
      } catch {
        // Continue — don't block save if a file fails
      }
    }

    const now = Date.now();
    const saved: Project = {
      id: project?.id ?? crypto.randomUUID(),
      name: name.trim(),
      genre,
      platform,
      target,
      references: references.trim(),
      pillars: pillars.trim(),
      notes: notes.trim(),
      decisions: decisions.trim(),
      attachments: [...keptAttachments, ...newAttachments],
      createdAt: project?.createdAt ?? now,
      updatedAt: now,
    };

    saveProject(saved);
    setUploading(false);
    onSaved(saved);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 flex-shrink-0">
          <h2 className="text-base font-semibold text-white">
            {isEdit ? "Edit Project" : "New Project"}
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">

            {/* Name */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Project name <span className="text-violet-400">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => { setName(e.target.value); setError(""); }}
                placeholder="e.g. Hollow Echo"
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors"
              />
            </div>

            {/* Genre + Platform row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Genre <span className="text-violet-400">*</span>
                </label>
                <select
                  value={genre}
                  onChange={(e) => { setGenre(e.target.value); setError(""); }}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors appearance-none"
                >
                  <option value="">Select genre…</option>
                  {GENRES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Platform
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors appearance-none"
                >
                  <option value="">Select…</option>
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Target audience */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Target audience
              </label>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors appearance-none"
              >
                <option value="">Select…</option>
                {TARGETS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {/* References */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                References
              </label>
              <input
                type="text"
                value={references}
                onChange={(e) => setReferences(e.target.value)}
                placeholder="Hollow Knight, Ori, Celeste..."
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors"
              />
            </div>

            {/* Design pillars */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Design pillars
              </label>
              <textarea
                value={pillars}
                onChange={(e) => setPillars(e.target.value)}
                placeholder="e.g. Exploration through atmosphere, High skill-ceiling combat..."
                rows={3}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors resize-none"
              />
            </div>

            {/* Key decisions */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Key decisions already made
                <span className="text-zinc-600 font-normal ml-1">(optional)</span>
              </label>
              <textarea
                value={decisions}
                onChange={(e) => setDecisions(e.target.value)}
                placeholder="e.g. No multiplayer, permadeath is permanent, pixel art style..."
                rows={3}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors resize-none"
              />
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Notes
                <span className="text-zinc-600 font-normal ml-1">(optional)</span>
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any additional context..."
                rows={2}
                className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-colors resize-none"
              />
            </div>

            {/* ── File attachments ── */}
            <div className="border-t border-zinc-800 pt-5">
              <label className="block text-xs font-medium text-zinc-400 mb-0.5">
                Project Documents
                <span className="text-zinc-600 font-normal ml-1">(optional)</span>
              </label>
              <p className="text-xs text-zinc-600 mb-3">
                Attach reference documents the AI will use as context for this project. Max {MAX_ATTACHMENTS} files.
              </p>

              {/* Existing attachments */}
              {keptAttachments.length > 0 && (
                <div className="space-y-1.5 mb-2">
                  {keptAttachments.map((att) => (
                    <div
                      key={att.documentId}
                      className="flex items-center gap-2 px-3 py-2 bg-zinc-800 rounded-lg"
                    >
                      <svg className="w-3.5 h-3.5 text-violet-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <span className="text-xs text-zinc-300 flex-1 truncate">{att.filename}</span>
                      <button
                        type="button"
                        onClick={() => removeExisting(att.documentId)}
                        className="text-zinc-600 hover:text-red-400 transition-colors flex-shrink-0"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Pending files */}
              {pendingFiles.length > 0 && (
                <div className="space-y-1.5 mb-2">
                  {pendingFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 px-3 py-2 bg-zinc-800/60 border border-dashed border-zinc-700 rounded-lg"
                    >
                      <svg className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                      <span className="text-xs text-zinc-400 flex-1 truncate">{file.name}</span>
                      <span className="text-xs text-zinc-600 flex-shrink-0">
                        {(file.size / 1024).toFixed(0)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => removePending(idx)}
                        className="text-zinc-600 hover:text-red-400 transition-colors flex-shrink-0"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Add file button */}
              {totalAttachments < MAX_ATTACHMENTS && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                    id="project-file-input"
                  />
                  <label
                    htmlFor="project-file-input"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-zinc-700 text-xs text-zinc-500 hover:border-zinc-600 hover:text-zinc-400 cursor-pointer transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    Add file (.pdf or .txt) — {MAX_ATTACHMENTS - totalAttachments} slot{MAX_ATTACHMENTS - totalAttachments !== 1 ? "s" : ""} remaining
                  </label>
                </>
              )}
            </div>

            {error && (
              <p className="text-red-400 text-xs">{error}</p>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-zinc-800 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="px-4 py-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              {uploading && (
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
              )}
              {uploading ? "Saving…" : isEdit ? "Save Changes" : "Save Project"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
