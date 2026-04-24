"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatSession, Project, ProjectDocument } from "@/lib/types";
import { clearApiKey, deleteChat, deleteProject, toggleFavoriteChat } from "@/lib/storage";

interface SidebarProps {
  chats: ChatSession[];
  projects: Project[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: (projectId?: string) => void;
  onDeleteChat: (id: string) => void;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (id: string) => void;
  onApiKeyCleared: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenDocument?: (docId: string, title: string) => void;
}

function TrashIcon() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
    </svg>
  );
}

function StarIcon({ filled }: { filled?: boolean }) {
  return filled ? (
    <svg className="w-3.5 h-3.5 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  ) : (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
    </svg>
  );
}

interface ChatItemProps {
  chat: ChatSession;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
}

function ChatItem({ chat, isActive, onSelect, onDelete, onToggleFavorite }: ChatItemProps) {
  function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    if (window.confirm("Delete this chat?")) {
      deleteChat(chat.id);
      onDelete();
    }
  }

  function handleStar(e: React.MouseEvent) {
    e.stopPropagation();
    toggleFavoriteChat(chat.id);
    onToggleFavorite();
  }

  return (
    <li className="group relative">
      <button
        onClick={onSelect}
        className={`w-full text-left pl-3 pr-14 py-1.5 rounded-md text-xs transition-colors truncate ${
          isActive
            ? "bg-violet-600/20 text-violet-200"
            : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/60"
        }`}
        title={chat.title}
      >
        {chat.isFavorite && (
          <span className="inline-block mr-1 text-yellow-400">★</span>
        )}
        {chat.title || "Untitled Chat"}
      </button>
      <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
        <button
          onClick={handleStar}
          className={`p-1 rounded transition-colors ${
            chat.isFavorite
              ? "text-yellow-400 hover:text-yellow-300"
              : "text-zinc-600 hover:text-yellow-400 hover:bg-zinc-700"
          }`}
          title={chat.isFavorite ? "Unfavorite" : "Favorite"}
        >
          <StarIcon filled={chat.isFavorite} />
        </button>
        <button
          onClick={handleDelete}
          className="p-1 rounded text-zinc-600 hover:text-red-400 hover:bg-zinc-700 transition-all"
          title="Delete chat"
        >
          <TrashIcon />
        </button>
      </div>
    </li>
  );
}

interface ProjectSectionProps {
  project: Project;
  chats: ChatSession[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onNewChat: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenDocument?: (docId: string, title: string) => void;
}

function ProjectSection({
  project,
  chats,
  activeChatId,
  onSelectChat,
  onDeleteChat,
  onToggleFavorite,
  onNewChat,
  onEdit,
  onDelete,
  onOpenDocument,
}: ProjectSectionProps) {
  const [expanded, setExpanded] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"chats" | "docs">("chats");

  const hasActiveChat = chats.some((c) => c.id === activeChatId);
  const docs = project.documents ?? [];

  function handleDeleteProject() {
    setMenuOpen(false);
    if (window.confirm(`Delete project "${project.name}"? Its chats will still exist in General.`)) {
      deleteProject(project.id);
      onDelete();
    }
  }

  return (
    <div className="mb-1">
      {/* Project header */}
      <div className={`group flex items-center gap-1 px-2 py-1.5 rounded-md ${hasActiveChat ? "text-zinc-200" : "text-zinc-400"} hover:text-zinc-200`}>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex-shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <svg
            className={`w-3 h-3 transition-transform ${expanded ? "rotate-90" : ""}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </button>

        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 text-left text-xs font-medium truncate"
          title={project.name}
        >
          {project.name}
        </button>

        <div className="relative flex-shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }}
            className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-500 hover:text-zinc-300 transition-all"
            title="Project options"
          >
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
              <circle cx="5" cy="12" r="1.5" />
              <circle cx="12" cy="12" r="1.5" />
              <circle cx="19" cy="12" r="1.5" />
            </svg>
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute left-0 top-6 z-20 w-36 bg-zinc-800 border border-zinc-700 rounded-lg shadow-xl py-1 text-xs">
                <button
                  onClick={() => { setMenuOpen(false); onEdit(); }}
                  className="w-full text-left px-3 py-2 text-zinc-300 hover:bg-zinc-700 hover:text-white transition-colors"
                >
                  Edit project
                </button>
                <button
                  onClick={handleDeleteProject}
                  className="w-full text-left px-3 py-2 text-red-400 hover:bg-zinc-700 hover:text-red-300 transition-colors"
                >
                  Delete project
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {expanded && (
        <div className="pl-5 pr-1">
          {/* Tabs */}
          <div className="flex gap-1 mb-1.5">
            <button
              onClick={() => setActiveTab("chats")}
              className={`text-xs px-2 py-0.5 rounded transition-colors ${
                activeTab === "chats"
                  ? "bg-zinc-700 text-zinc-200"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Chats
            </button>
            <button
              onClick={() => setActiveTab("docs")}
              className={`text-xs px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${
                activeTab === "docs"
                  ? "bg-zinc-700 text-zinc-200"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              Docs
              {docs.length > 0 && (
                <span className="bg-violet-600/30 text-violet-300 rounded-full px-1 text-[10px] tabular-nums">
                  {docs.length}
                </span>
              )}
            </button>
          </div>

          {activeTab === "chats" ? (
            <>
              {chats.length > 0 ? (
                <ul className="space-y-0.5">
                  {chats.map((chat) => (
                    <ChatItem
                      key={chat.id}
                      chat={chat}
                      isActive={activeChatId === chat.id}
                      onSelect={() => onSelectChat(chat.id)}
                      onDelete={() => onDeleteChat(chat.id)}
                      onToggleFavorite={() => onToggleFavorite(chat.id)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-600 px-2 py-1">No chats yet</p>
              )}
              <button
                onClick={onNewChat}
                className="mt-1 w-full text-left pl-3 py-1 text-xs text-zinc-600 hover:text-violet-400 transition-colors"
              >
                + New chat
              </button>
            </>
          ) : (
            <>
              {docs.length > 0 ? (
                <ul className="space-y-0.5">
                  {docs.map((doc) => (
                    <li key={doc.id}>
                      <button
                        onClick={() => onOpenDocument?.(doc.id, doc.title)}
                        className="w-full text-left px-2 py-1.5 rounded-md text-xs text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors group/doc"
                      >
                        <div className="truncate">{doc.title}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] bg-violet-900/40 text-violet-400 rounded px-1 py-0.5">
                            {doc.doc_type}
                          </span>
                          <span className="text-[10px] text-zinc-600">
                            {new Date(doc.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-zinc-600 px-2 py-1">No documents yet</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── Search results ────────────────────────────────────────────────────────────

interface SearchDoc extends ProjectDocument {
  projectName: string;
  projectId: string;
}

interface SearchResultsProps {
  query: string;
  chats: ChatSession[];
  projects: Project[];
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onOpenDocument?: (docId: string, title: string) => void;
}

function SearchResults({ query, chats, projects, activeChatId, onSelectChat, onOpenDocument }: SearchResultsProps) {
  const lower = query.toLowerCase();

  const matchingChats = chats.filter((c) =>
    (c.title || "Untitled Chat").toLowerCase().includes(lower)
  );

  const allDocs: SearchDoc[] = projects.flatMap((p) =>
    (p.documents ?? []).map((d) => ({ ...d, projectName: p.name, projectId: p.id }))
  );
  const matchingDocs = allDocs.filter((d) => d.title.toLowerCase().includes(lower));

  const hasResults = matchingChats.length > 0 || matchingDocs.length > 0;

  if (!hasResults) {
    return (
      <div className="px-4 py-6 text-center text-xs text-zinc-600">
        No results for &quot;{query}&quot;
      </div>
    );
  }

  return (
    <div className="px-2 py-2 space-y-3">
      {matchingChats.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider px-2 mb-1">
            Chats
          </p>
          <ul className="space-y-0.5">
            {matchingChats.slice(0, 8).map((chat) => (
              <li key={chat.id}>
                <button
                  onClick={() => onSelectChat(chat.id)}
                  className={`w-full text-left pl-3 pr-2 py-1.5 rounded-md text-xs transition-colors truncate ${
                    activeChatId === chat.id
                      ? "bg-violet-600/20 text-violet-200"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
                  }`}
                >
                  {chat.isFavorite && <span className="text-yellow-400 mr-1">★</span>}
                  {chat.title || "Untitled Chat"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {matchingDocs.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider px-2 mb-1">
            Documents
          </p>
          <ul className="space-y-0.5">
            {matchingDocs.slice(0, 6).map((doc) => (
              <li key={doc.id}>
                <button
                  onClick={() => onOpenDocument?.(doc.id, doc.title)}
                  className="w-full text-left px-3 py-1.5 rounded-md text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 transition-colors"
                >
                  <div className="truncate">{doc.title}</div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[10px] bg-violet-900/40 text-violet-400 rounded px-1 py-0.5">
                      {doc.doc_type}
                    </span>
                    <span className="text-[10px] text-zinc-600">{doc.projectName}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Main Sidebar ──────────────────────────────────────────────────────────────

export default function Sidebar({
  chats,
  projects,
  activeChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onNewProject,
  onEditProject,
  onDeleteProject,
  onApiKeyCleared,
  onToggleFavorite,
  onOpenDocument,
}: SidebarProps) {
  const [generalExpanded, setGeneralExpanded] = useState(true);
  const [docCount, setDocCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();

  const generalChats = chats.filter((c) => !c.projectId);
  const favoriteChats = chats.filter((c) => c.isFavorite);
  const isSearching = searchQuery.trim().length > 0;

  useEffect(() => {
    fetch("/api/documents")
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setDocCount(data.length); })
      .catch(() => {});
  }, []);

  // Escape clears search
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && searchQuery) {
        setSearchQuery("");
        searchRef.current?.blur();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchQuery]);

  function handleChangeApiKey() {
    clearApiKey();
    onApiKeyCleared();
  }

  return (
    <aside className="w-60 flex-shrink-0 bg-zinc-900 border-r border-zinc-800 flex flex-col h-full">
      {/* Logo */}
      <div className="px-4 py-4 border-b border-zinc-800 flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-violet-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 01-.657.643 48.39 48.39 0 01-4.163-.3c.186 1.613.293 3.25.315 4.907a.656.656 0 01-.658.663v0c-.355 0-.676-.186-.959-.401a1.647 1.647 0 00-1.003-.349c-1.036 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401v0c.31 0 .555.26.532.57a48.039 48.039 0 01-.642 5.056c1.518.19 3.058.309 4.616.354a.64.64 0 00.657-.643v0c0-.355-.186-.676-.401-.959a1.647 1.647 0 01-.349-1.003c0-1.035 1.008-1.875 2.25-1.875 1.243 0 2.25.84 2.25 1.875 0 .369-.128.713-.349 1.003-.215.283-.4.604-.4.959v0c0 .333.277.599.61.58a48.1 48.1 0 005.427-.63 48.05 48.05 0 00.582-4.717.532.532 0 00-.533-.57v0c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.035 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.37 0 .713.128 1.003.349.283.215.604.401.959.401v0a.656.656 0 00.658-.663 48.422 48.422 0 00-.37-5.36c-1.886.342-3.81.574-5.766.689a.578.578 0 01-.61-.58v0z" />
            </svg>
          </div>
          <span className="font-semibold text-white text-sm tracking-tight">CoreLoop AI</span>
        </div>
      </div>

      {/* Search bar — Change 1 */}
      <div className="px-3 pt-2 pb-1 flex-shrink-0">
        <div className="flex items-center gap-2 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 focus-within:border-zinc-500 transition-colors">
          <svg className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats and documents..."
            className="flex-1 bg-transparent text-xs text-zinc-300 placeholder-zinc-600 focus:outline-none min-w-0"
          />
          {isSearching && (
            <button
              onClick={() => setSearchQuery("")}
              className="flex-shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {isSearching ? (
        /* Search results view */
        <div className="flex-1 overflow-y-auto">
          <SearchResults
            query={searchQuery}
            chats={chats}
            projects={projects}
            activeChatId={activeChatId}
            onSelectChat={(id) => { onSelectChat(id); setSearchQuery(""); }}
            onOpenDocument={(id, title) => { onOpenDocument?.(id, title); setSearchQuery(""); }}
          />
        </div>
      ) : (
        <>
          {/* Action buttons */}
          <div className="px-3 pt-1 pb-2 flex flex-col gap-1 flex-shrink-0">
            <button
              onClick={() => onNewChat()}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors font-medium"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              New Chat
            </button>
            <button
              onClick={onNewProject}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
              </svg>
              New Project
            </button>
          </div>

          {/* Scrollable list */}
          <div className="flex-1 overflow-y-auto px-2 pb-2">

            {/* Favorites section — Change 2 */}
            {favoriteChats.length > 0 && (
              <div className="mb-2">
                <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider px-2 py-1">
                  Favorites
                </p>
                <ul className="space-y-0.5">
                  {favoriteChats.map((chat) => (
                    <ChatItem
                      key={chat.id}
                      chat={chat}
                      isActive={activeChatId === chat.id}
                      onSelect={() => onSelectChat(chat.id)}
                      onDelete={() => onDeleteChat(chat.id)}
                      onToggleFavorite={() => onToggleFavorite(chat.id)}
                    />
                  ))}
                </ul>
              </div>
            )}

            {/* Projects — Change 3: with Chats/Docs tabs */}
            {projects.map((project) => {
              const projectChats = chats
                .filter((c) => c.projectId === project.id)
                .sort((a, b) => b.updatedAt - a.updatedAt);
              return (
                <ProjectSection
                  key={project.id}
                  project={project}
                  chats={projectChats}
                  activeChatId={activeChatId}
                  onSelectChat={onSelectChat}
                  onDeleteChat={onDeleteChat}
                  onToggleFavorite={onToggleFavorite}
                  onNewChat={() => onNewChat(project.id)}
                  onEdit={() => onEditProject(project)}
                  onDelete={() => onDeleteProject(project.id)}
                  onOpenDocument={onOpenDocument}
                />
              );
            })}

            {/* General section */}
            <div className="mt-1">
              <div className="group flex items-center gap-1 px-2 py-1.5 rounded-md text-zinc-400 hover:text-zinc-200">
                <button
                  onClick={() => setGeneralExpanded((v) => !v)}
                  className="flex-shrink-0 text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                  <svg
                    className={`w-3 h-3 transition-transform ${generalExpanded ? "rotate-90" : ""}`}
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
                <button
                  onClick={() => setGeneralExpanded((v) => !v)}
                  className="flex-1 text-left text-xs font-medium"
                >
                  General
                </button>
              </div>

              {generalExpanded && (
                <div className="pl-5 pr-1">
                  {generalChats.length > 0 ? (
                    <ul className="space-y-0.5">
                      {generalChats.map((chat) => (
                        <ChatItem
                          key={chat.id}
                          chat={chat}
                          isActive={activeChatId === chat.id}
                          onSelect={() => onSelectChat(chat.id)}
                          onDelete={() => onDeleteChat(chat.id)}
                          onToggleFavorite={() => onToggleFavorite(chat.id)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-zinc-600 px-2 py-1">No chats yet</p>
                  )}
                  <button
                    onClick={() => onNewChat()}
                    className="mt-1 w-full text-left pl-3 py-1 text-xs text-zinc-600 hover:text-violet-400 transition-colors"
                  >
                    + New chat
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Tools + Library + Change API Key */}
      <div className="px-3 py-3 border-t border-zinc-800 flex-shrink-0 flex flex-col gap-1">
        <Link
          href="/tools"
          className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
            pathname === "/tools"
              ? "text-white bg-zinc-800"
              : "text-zinc-400 hover:text-white hover:bg-zinc-800"
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l5.653-4.655m5.867-9.575l-3.146 3.14m0 0a3.002 3.002 0 00-4.243 4.243m4.243-4.243L9.884 8.49M3.75 3.75l16.5 16.5" />
          </svg>
          <span>Tools</span>
        </Link>
        <Link
          href="/library"
          className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
            pathname === "/library"
              ? "text-white bg-zinc-800"
              : "text-zinc-400 hover:text-white hover:bg-zinc-800"
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
          </svg>
          <span className="flex-1">Library</span>
          {docCount > 0 && (
            <span className="text-xs bg-violet-600/30 text-violet-300 rounded-full px-1.5 py-0.5 font-medium tabular-nums">
              {docCount}
            </span>
          )}
        </Link>
        <button
          onClick={handleChangeApiKey}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 rounded-lg transition-colors"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z" />
          </svg>
          Change API Key
        </button>
      </div>
    </aside>
  );
}
