"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import UploadModal from "./UploadModal";
import ProjectModal from "./ProjectModal";
import DocumentViewer from "./DocumentViewer";
import { ChatSession, Project } from "@/lib/types";
import { getAllChats, getAllProjects, deleteChat } from "@/lib/storage";

interface DocRecord {
  id: string;
  title: string;
  genre: string | null;
  doc_type: string | null;
  created_at: string;
}

const DOC_TYPE_LABELS: Record<string, string> = {
  knowledge_base: "Knowledge Base",
  game_analysis: "Game Analysis",
  user_upload: "My GDD",
  template: "Template",
  project_reference: "Project File",
};

const GENRE_COLORS: Record<string, string> = {
  Action: "bg-red-900/40 text-red-300",
  "Action-Adventure": "bg-orange-900/40 text-orange-300",
  RPG: "bg-purple-900/40 text-purple-300",
  Metroidvania: "bg-pink-900/40 text-pink-300",
  Roguelike: "bg-yellow-900/40 text-yellow-300",
  Platformer: "bg-lime-900/40 text-lime-300",
  Strategy: "bg-blue-900/40 text-blue-300",
  Simulation: "bg-emerald-900/40 text-emerald-300",
  Fighting: "bg-rose-900/40 text-rose-300",
  Shooter: "bg-amber-900/40 text-amber-300",
  Horror: "bg-zinc-800 text-zinc-300",
  Puzzle: "bg-cyan-900/40 text-cyan-300",
  MOBA: "bg-indigo-900/40 text-indigo-300",
  "Battle Royale": "bg-red-900/40 text-red-300",
  Survival: "bg-green-900/40 text-green-300",
  "Idle/Clicker": "bg-sky-900/40 text-sky-300",
  "F2P Mobile": "bg-violet-900/40 text-violet-300",
  Narrative: "bg-fuchsia-900/40 text-fuchsia-300",
};

function genreColor(genre: string | null): string {
  if (!genre) return "bg-zinc-800 text-zinc-400";
  return GENRE_COLORS[genre] ?? "bg-zinc-800 text-zinc-300";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const SYSTEM_TYPES = new Set(["knowledge_base", "game_analysis", "gdd"]);

function isSystemDoc(doc: DocRecord): boolean {
  return SYSTEM_TYPES.has(doc.doc_type ?? "");
}

// ── Spinner ───────────────────────────────────────────────────────────────────

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
    </svg>
  );
}

// ── System doc info modal ─────────────────────────────────────────────────────

interface SystemDocModalProps {
  doc: DocRecord & { chunk_count?: number };
  onClose: () => void;
}

function SystemDocModal({ doc, onClose }: SystemDocModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <h2 className="text-sm font-semibold text-zinc-100">Document Info</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Title</p>
            <p className="text-sm text-zinc-200 font-medium">{doc.title}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {doc.genre && (
              <div>
                <p className="text-xs text-zinc-500 mb-0.5">Genre</p>
                <p className="text-sm text-zinc-300">{doc.genre}</p>
              </div>
            )}
            {doc.doc_type && (
              <div>
                <p className="text-xs text-zinc-500 mb-0.5">Type</p>
                <p className="text-sm text-zinc-300">{DOC_TYPE_LABELS[doc.doc_type] ?? doc.doc_type}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-zinc-500 mb-0.5">Added</p>
              <p className="text-sm text-zinc-300">{formatDate(doc.created_at)}</p>
            </div>
            {doc.chunk_count !== undefined && (
              <div>
                <p className="text-xs text-zinc-500 mb-0.5">Chunks</p>
                <p className="text-sm text-zinc-300">{doc.chunk_count}</p>
              </div>
            )}
          </div>
          <div className="mt-2 px-3 py-2.5 rounded-lg bg-violet-950/30 border border-violet-800/40">
            <p className="text-xs text-violet-300 leading-relaxed">
              This document is part of the knowledge base. The AI uses it automatically when you chat.
            </p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-zinc-800">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 rounded-lg border border-zinc-700 text-zinc-400 text-sm hover:text-zinc-200 hover:border-zinc-600 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Single document card ───────────────────────────────────────────────────────

interface DocCardProps {
  doc: DocRecord;
  deletable: boolean;
  deletingId: string | null;
  previewingId: string | null;
  onDelete: (id: string) => void;
  onPreview: (doc: DocRecord) => void;
}

function DocCard({ doc, deletable, deletingId, previewingId, onDelete, onPreview }: DocCardProps) {
  const isLoading = previewingId === doc.id;

  return (
    <div
      onClick={() => onPreview(doc)}
      className="group bg-zinc-900 border border-zinc-800 rounded-xl p-4 hover:border-zinc-600 transition-colors flex flex-col gap-3 cursor-pointer relative"
    >
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-900/80 rounded-xl">
          <SpinnerIcon className="w-5 h-5 text-violet-400 animate-spin" />
        </div>
      )}

      {/* Title row */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium text-zinc-200 leading-snug line-clamp-2">
          {doc.title}
        </h3>
        {deletable && (
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(doc.id); }}
            disabled={deletingId === doc.id}
            className="flex-shrink-0 p-1 rounded text-zinc-600 hover:text-red-400 hover:bg-zinc-800 opacity-0 group-hover:opacity-100 transition-all disabled:opacity-50"
            title="Delete document"
          >
            {deletingId === doc.id ? (
              <SpinnerIcon className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
            )}
          </button>
        )}
      </div>

      {/* Tags */}
      <div className="flex flex-wrap gap-1.5">
        {!deletable && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-violet-900/30 text-violet-400 border border-violet-800/40 font-medium">
            Pre-loaded
          </span>
        )}
        {doc.genre && (
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${genreColor(doc.genre)}`}>
            {doc.genre}
          </span>
        )}
        {doc.doc_type && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400">
            {DOC_TYPE_LABELS[doc.doc_type] ?? doc.doc_type}
          </span>
        )}
      </div>

      {/* Date + preview hint */}
      <div className="flex items-center justify-between mt-auto">
        <p className="text-xs text-zinc-600">{formatDate(doc.created_at)}</p>
        <p className="text-xs text-zinc-700 group-hover:text-zinc-500 transition-colors">
          {isSystemDoc(doc) ? "View info →" : "Preview →"}
        </p>
      </div>
    </div>
  );
}

// ── Section with heading + card grid ──────────────────────────────────────────

interface LibrarySectionProps {
  title: string;
  description: string;
  docs: DocRecord[];
  deletable: boolean;
  deletingId: string | null;
  previewingId: string | null;
  onDelete: (id: string) => void;
  onPreview: (doc: DocRecord) => void;
  emptyMessage?: string;
  onUpload?: () => void;
}

function LibrarySection({
  title, description, docs, deletable, deletingId, previewingId,
  onDelete, onPreview, emptyMessage, onUpload,
}: LibrarySectionProps) {
  return (
    <div className="mb-10">
      <div className="mb-4">
        <h2 className="text-sm font-semibold text-zinc-300">{title}</h2>
        <p className="text-xs text-zinc-600 mt-0.5">{description}</p>
      </div>
      {docs.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg border border-dashed border-zinc-800 text-zinc-600 text-xs">
          {emptyMessage ?? "No documents in this section."}
          {onUpload && (
            <button
              onClick={onUpload}
              className="ml-auto text-violet-400 hover:text-violet-300 transition-colors whitespace-nowrap"
            >
              Upload now →
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl">
          {docs.map((doc) => (
            <DocCard
              key={doc.id}
              doc={doc}
              deletable={deletable}
              deletingId={deletingId}
              previewingId={previewingId}
              onDelete={onDelete}
              onPreview={onPreview}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Top-level content area ─────────────────────────────────────────────────────

interface LibraryContentProps {
  documents: DocRecord[];
  deletingId: string | null;
  previewingId: string | null;
  onDelete: (id: string) => void;
  onPreview: (doc: DocRecord) => void;
  onUpload: () => void;
}

function LibraryContent({ documents, deletingId, previewingId, onDelete, onPreview, onUpload }: LibraryContentProps) {
  const systemDocs = documents.filter(isSystemDoc);
  const userDocs = documents.filter((d) => !isSystemDoc(d));

  return (
    <>
      <LibrarySection
        title="Knowledge Base"
        description="Pre-loaded game design knowledge — used automatically in every chat."
        docs={systemDocs}
        deletable={false}
        deletingId={deletingId}
        previewingId={previewingId}
        onDelete={onDelete}
        onPreview={onPreview}
        emptyMessage="Knowledge base not yet seeded. Run: npm run seed"
      />
      <LibrarySection
        title="My Documents"
        description="Your uploaded GDDs, analyses, and templates."
        docs={userDocs}
        deletable={true}
        deletingId={deletingId}
        previewingId={previewingId}
        onDelete={onDelete}
        onPreview={onPreview}
        emptyMessage="No uploads yet."
        onUpload={onUpload}
      />
    </>
  );
}

export default function LibraryScreen() {
  const router = useRouter();

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [documents, setDocuments] = useState<DocRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [modalProject, setModalProject] = useState<Project | "new" | null>(null);

  // Preview state
  const [systemModalDoc, setSystemModalDoc] = useState<(DocRecord & { chunk_count?: number }) | null>(null);
  const [viewerDoc, setViewerDoc] = useState<{ markdown: string; title: string } | null>(null);

  useEffect(() => {
    setChats(getAllChats());
    setProjects(getAllProjects());
    fetchDocuments();
  }, []);

  async function fetchDocuments() {
    setLoading(true);
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      if (Array.isArray(data)) setDocuments(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  function handleUploaded() {
    fetchDocuments();
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this document and all its chunks?")) return;
    setDeletingId(id);
    try {
      await fetch(`/api/documents/${id}`, { method: "DELETE" });
      setDocuments((prev) => prev.filter((d) => d.id !== id));
    } catch {
      // ignore
    } finally {
      setDeletingId(null);
    }
  }

  async function handlePreview(doc: DocRecord) {
    if (isSystemDoc(doc)) {
      // Fetch chunk count then show metadata modal
      setPreviewingId(doc.id);
      try {
        const res = await fetch(`/api/documents/${doc.id}`);
        const data = await res.json();
        setSystemModalDoc({ ...doc, chunk_count: data.chunk_count });
      } catch {
        setSystemModalDoc(doc);
      } finally {
        setPreviewingId(null);
      }
    } else {
      // Fetch full content and open DocumentViewer
      setPreviewingId(doc.id);
      try {
        const res = await fetch(`/api/documents/${doc.id}`);
        const data = await res.json();
        if (data.content) {
          setViewerDoc({ markdown: data.content, title: doc.title });
        }
      } catch {
        // ignore
      } finally {
        setPreviewingId(null);
      }
    }
  }

  function handleProjectSaved(project: Project) {
    setModalProject(null);
    setProjects(getAllProjects());
  }

  function handleDeleteProject(id: string) {
    setProjects(getAllProjects());
  }

  function handleDeleteChat(id: string) {
    deleteChat(id);
    setChats(getAllChats());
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
          onEditProject={(p) => setModalProject(p)}
          onDeleteProject={handleDeleteProject}
          onApiKeyCleared={() => router.push("/")}
          onToggleFavorite={() => {}}
        />

        <main className="flex-1 flex flex-col bg-zinc-950 min-w-0 overflow-hidden">
          {/* Header */}
          <div className="border-b border-zinc-800 px-6 py-4 flex-shrink-0 flex items-center justify-between">
            <div>
              <h1 className="text-lg font-semibold text-zinc-100">Knowledge Library</h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Documents indexed for RAG — they enrich every chat response
              </p>
            </div>
            <button
              onClick={() => setShowUpload(true)}
              className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Upload Document
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            {loading ? (
              <div className="flex items-center justify-center h-48">
                <svg className="w-6 h-6 text-zinc-600 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4} />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                </svg>
              </div>
            ) : (
              <LibraryContent
                documents={documents}
                deletingId={deletingId}
                previewingId={previewingId}
                onDelete={handleDelete}
                onPreview={handlePreview}
                onUpload={() => setShowUpload(true)}
              />
            )}
          </div>
        </main>
      </div>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onUploaded={handleUploaded}
        />
      )}

      {modalProject !== null && (
        <ProjectModal
          project={modalProject === "new" ? null : modalProject}
          onClose={() => setModalProject(null)}
          onSaved={handleProjectSaved}
        />
      )}

      {systemModalDoc && (
        <SystemDocModal
          doc={systemModalDoc}
          onClose={() => setSystemModalDoc(null)}
        />
      )}

      {viewerDoc && (
        <DocumentViewer
          markdown={viewerDoc.markdown}
          title={viewerDoc.title}
          project={null}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </>
  );
}
