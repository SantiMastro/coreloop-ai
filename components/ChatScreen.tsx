"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Sidebar from "./Sidebar";
import MessageBubble from "./MessageBubble";
import ProjectModal from "./ProjectModal";
import DocumentGeneratorModal from "./DocumentGeneratorModal";
import DocumentViewer from "./DocumentViewer";
import FeedbackModal from "./FeedbackModal";
import { ChatSession, Message, Project } from "@/lib/types";
import {
  getAllChats,
  getAllProjects,
  getChatById,
  getProjectById,
  createNewChat,
  appendMessage,
  updateLastMessage,
  getApiKey,
  toggleFavoriteChat,
  saveChat,
  updateDocumentContent,
} from "@/lib/storage";

const SUGGESTION_CHIPS = [
  "Help me design a core loop",
  "Generate a GDD for my project",
  "Create a one-pager",
  "Generate a systems design doc",
];

interface ChatScreenProps {
  onApiKeyCleared: () => void;
}

interface DocViewerState {
  markdown: string;
  title: string;
  editable?: boolean;
  chatId?: string;
  messageId?: string;
}

export default function ChatScreen({ onApiKeyCleared }: ChatScreenProps) {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeChat, setActiveChat] = useState<ChatSession | null>(null);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const [modalProject, setModalProject] = useState<Project | "new" | null>(null);
  const [showDocGenerator, setShowDocGenerator] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [showProjectDocs, setShowProjectDocs] = useState(false);
  const [docViewer, setDocViewer] = useState<DocViewerState | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const allChats = getAllChats();
    const allProjects = getAllProjects();
    setChats(allChats);
    setProjects(allProjects);
    if (allChats.length > 0) {
      setActiveChat(allChats[0]);
    } else {
      setActiveChat(createNewChat());
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages, isTyping]);

  function refreshAll() {
    setChats(getAllChats());
    setProjects(getAllProjects());
  }

  function handleNewChat(projectId?: string) {
    const chat = createNewChat(projectId);
    setActiveChat(chat);
    setInput("");
  }

  function handleSelectChat(id: string) {
    const chat = getChatById(id);
    if (chat) setActiveChat(chat);
  }

  function handleDeleteChat(id: string) {
    const remaining = getAllChats();
    setChats(remaining);
    if (activeChat?.id === id) {
      setActiveChat(remaining.length > 0 ? remaining[0] : createNewChat());
    }
  }

  function handleToggleFavorite(id: string) {
    toggleFavoriteChat(id);
    refreshAll();
    // If the toggled chat is the active one, re-read it
    if (activeChat?.id === id) {
      const updated = getChatById(id);
      if (updated) setActiveChat(updated);
    }
  }

  function handleProjectSaved(project: Project) {
    setModalProject(null);
    refreshAll();
    if (!projects.find((p) => p.id === project.id)) {
      handleNewChat(project.id);
    }
  }

  function handleDeleteProject(id: string) {
    refreshAll();
    if (activeChat?.projectId === id) {
      const updated = { ...activeChat, projectId: undefined };
      setActiveChat(updated);
    }
  }

  // Open a document from sidebar / search by fetching from Supabase
  async function handleOpenDocument(docId: string, title: string) {
    try {
      const res = await fetch(`/api/documents/${docId}`);
      if (!res.ok) return;
      const doc = await res.json();
      if (doc.content) {
        setDocViewer({ markdown: doc.content, title: doc.title ?? title });
      }
    } catch {
      // non-fatal
    }
  }

  const activeProject: Project | null =
    activeChat?.projectId ? (getProjectById(activeChat.projectId) ?? null) : null;

  const handleSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      const apiKey = getApiKey();
      if (!apiKey) return;

      let session = activeChat ?? createNewChat();

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: trimmed,
        timestamp: Date.now(),
      };
      session = appendMessage(session, userMsg);
      setActiveChat({ ...session });
      setChats(getAllChats());
      setInput("");

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }

      const assistantMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "",
        timestamp: Date.now(),
      };
      session = appendMessage(session, assistantMsg);
      setActiveChat({ ...session });

      setIsTyping(true);
      setIsStreaming(true);

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const project: Project | null = session.projectId
        ? (getProjectById(session.projectId) ?? null)
        : null;

      // Change 5: Build projectChats context for memory requests
      let projectChats: Array<{ title: string; messages: Array<{ role: string; content: string }> }> = [];
      if (project) {
        const allChatsNow = getAllChats();
        projectChats = allChatsNow
          .filter((c) => c.projectId === project.id && c.id !== session.id)
          .slice(0, 10)
          .map((c) => ({
            title: c.title || "Untitled Chat",
            messages: c.messages
              .filter((m) => !m.type) // exclude document messages
              .slice(-5)
              .map((m) => ({ role: m.role, content: m.content.slice(0, 600) })),
          }));
      }

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey,
            project,
            projectChats,
            messages: session.messages
              .slice(0, -1)
              .map((m) => ({ role: m.role, content: m.content })),
          }),
          signal: ctrl.signal,
        });

        if (!res.ok || !res.body) {
          const err = await res.json().catch(() => ({ error: "Request failed" }));
          session = updateLastMessage(session, `Error: ${err.error}`);
          setActiveChat({ ...session });
          setChats(getAllChats());
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let firstChunk = true;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const data = line.slice(6).trim();
            if (data === "[DONE]") break;
            try {
              const parsed = JSON.parse(data);
              if (parsed.error) {
                accumulated = `Error: ${parsed.error}`;
              } else if (parsed.text) {
                if (firstChunk) {
                  setIsTyping(false);
                  firstChunk = false;
                }
                accumulated += parsed.text;
              }
            } catch {
              // ignore malformed chunks
            }
          }

          session = updateLastMessage(session, accumulated);
          setActiveChat({ ...session });
        }

        setChats(getAllChats());
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          session = updateLastMessage(session, "Something went wrong. Please try again.");
          setActiveChat({ ...session });
          setChats(getAllChats());
        }
      } finally {
        setIsStreaming(false);
        setIsTyping(false);
        abortRef.current = null;
      }
    },
    [activeChat, isStreaming]
  );

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(input);
    }
  }

  function handleTextareaChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
  }

  // Change 4: Append a document card message to the active chat after generation
  function appendDocumentMessage(markdown: string, title: string) {
    let session = activeChat;
    if (!session) return;

    const docMsg: Message = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: `[Document generated: ${title}]`,
      timestamp: Date.now(),
      type: "document",
      documentTitle: title,
      documentContent: markdown,
      documentPreview: markdown.slice(0, 300),
    };

    session = appendMessage(session, docMsg);
    setActiveChat({ ...session });
    setChats(getAllChats());
  }

  // Change 4: Open a document message in edit mode
  function handleOpenDocumentEdit(msg: Message) {
    if (!activeChat) return;
    setDocViewer({
      markdown: msg.documentContent ?? "",
      title: msg.documentTitle ?? "Document",
      editable: true,
      chatId: activeChat.id,
      messageId: msg.id,
    });
  }

  // Change 4: Save edited document content back to the chat message, then ask for review
  function handleDocumentSaved(newContent: string) {
    if (!docViewer?.chatId || !docViewer?.messageId) return;
    updateDocumentContent(docViewer.chatId, docViewer.messageId, newContent);
    setDocViewer(null);
    refreshAll();
    // Re-read the active chat from storage so it reflects the edit
    const updated = getChatById(docViewer.chatId);
    if (updated) setActiveChat(updated);
    // Auto-send review request
    const title = docViewer.title;
    setTimeout(() => {
      handleSend(`I just edited the "${title}". Can you review my changes and give me feedback on what I modified?`);
    }, 300);
  }

  // Change 4: Get AI feedback on a document message
  function handleGetAIFeedback(msg: Message) {
    const title = msg.documentTitle ?? "this document";
    const content = msg.documentContent ?? "";
    const prompt = `Please review "${title}" and give me structured feedback.\n\nDocument content:\n\n${content.slice(0, 6000)}`;
    handleSend(prompt);
  }

  const messages = activeChat?.messages ?? [];
  const isEmpty = messages.length === 0;
  const projectDocs = activeProject?.documents ?? [];

  return (
    <>
      <div className="flex h-full">
        <Sidebar
          chats={chats}
          projects={projects}
          activeChatId={activeChat?.id ?? null}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onDeleteChat={handleDeleteChat}
          onNewProject={() => setModalProject("new")}
          onEditProject={(p) => setModalProject(p)}
          onDeleteProject={handleDeleteProject}
          onApiKeyCleared={onApiKeyCleared}
          onToggleFavorite={handleToggleFavorite}
          onOpenDocument={handleOpenDocument}
        />

        {/* Main area */}
        <main className="flex-1 flex flex-col bg-zinc-950 min-w-0">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto">
            {isEmpty ? (
              <div className="flex flex-col items-center justify-center h-full px-6 pb-24">
                <h2 className="text-2xl font-semibold text-zinc-200 mb-3">
                  What are you designing today?
                </h2>
                <p className="text-zinc-500 text-sm mb-8">
                  Ask me anything about game design.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {SUGGESTION_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      onClick={() => handleSend(chip)}
                      className="px-4 py-2 rounded-full border border-zinc-700 text-zinc-300 text-sm hover:border-violet-500 hover:text-violet-300 hover:bg-violet-950/30 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto w-full px-4 py-6 space-y-4">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    onOpenDocumentEdit={handleOpenDocumentEdit}
                    onGetAIFeedback={handleGetAIFeedback}
                  />
                ))}

                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-zinc-800 rounded-2xl rounded-tl-sm px-4 py-3">
                      <div className="flex items-center gap-1">
                        <span className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce [animation-delay:0ms]" />
                        <span className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce [animation-delay:150ms]" />
                        <span className="w-2 h-2 bg-zinc-400 rounded-full animate-bounce [animation-delay:300ms]" />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Project indicator + input bar */}
          <div className="border-t border-zinc-800 bg-zinc-950 px-4 pt-3 pb-4">
            <div className="max-w-3xl mx-auto">
              {/* Active project indicator */}
              <div className="flex items-center gap-2 mb-3 px-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    activeProject ? "bg-violet-500" : "bg-zinc-600"
                  }`}
                />
                <span className="text-xs text-zinc-500 truncate flex-1">
                  {activeProject
                    ? `Project: ${activeProject.name}${activeProject.genre ? ` — ${activeProject.genre}` : ""}${(activeProject.documents?.length ?? 0) > 0 ? ` · ${activeProject.documents!.length} doc${activeProject.documents!.length === 1 ? "" : "s"}` : ""}`
                    : "General Chat"}
                </span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {/* Change 3: Docs button */}
                  {activeProject && projectDocs.length > 0 && (
                    <div className="relative">
                      <button
                        onClick={() => setShowProjectDocs((v) => !v)}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-zinc-300 hover:bg-zinc-800/60 border border-zinc-700/50 transition-colors"
                      >
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        Docs
                        <span className="text-[10px] bg-zinc-700 rounded-full px-1 tabular-nums">
                          {projectDocs.length}
                        </span>
                      </button>

                      {/* Project docs dropdown */}
                      {showProjectDocs && (
                        <>
                          <div
                            className="fixed inset-0 z-10"
                            onClick={() => setShowProjectDocs(false)}
                          />
                          <div className="absolute bottom-full right-0 mb-1 z-20 w-72 bg-zinc-800 border border-zinc-700 rounded-xl shadow-2xl py-2 max-h-80 overflow-y-auto">
                            <p className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider px-3 pb-1.5">
                              {activeProject.name} — Documents
                            </p>
                            {projectDocs.map((doc) => (
                              <button
                                key={doc.id}
                                onClick={() => {
                                  setShowProjectDocs(false);
                                  handleOpenDocument(doc.id, doc.title);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-zinc-700 transition-colors"
                              >
                                <div className="text-xs text-zinc-200 truncate">{doc.title}</div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[10px] bg-violet-900/50 text-violet-400 rounded px-1 py-0.5">
                                    {doc.doc_type}
                                  </span>
                                  <span className="text-[10px] text-zinc-500">
                                    {new Date(doc.created_at).toLocaleDateString()}
                                  </span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <button
                    onClick={() => setShowFeedback(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-zinc-300 hover:bg-zinc-800/60 border border-zinc-700/50 transition-colors"
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Feedback
                  </button>
                  {activeProject && (
                    <button
                      onClick={() => setShowDocGenerator(true)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-violet-400 hover:text-violet-300 hover:bg-violet-950/30 border border-violet-800/50 transition-colors"
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Generate Document
                    </button>
                  )}
                </div>
              </div>

              {/* Input */}
              <div className="flex items-end gap-3 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 focus-within:border-zinc-600 transition-colors">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about game design..."
                  rows={1}
                  disabled={isStreaming}
                  className="flex-1 bg-transparent text-zinc-100 placeholder-zinc-500 text-sm resize-none focus:outline-none leading-relaxed min-h-[24px] max-h-40"
                />
                <button
                  onClick={() => handleSend(input)}
                  disabled={!input.trim() || isStreaming}
                  className="flex-shrink-0 w-8 h-8 bg-violet-600 hover:bg-violet-500 disabled:bg-zinc-700 disabled:cursor-not-allowed rounded-lg flex items-center justify-center transition-colors mb-0.5"
                >
                  {isStreaming ? (
                    <svg className="w-4 h-4 text-zinc-300 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.269 20.876L5.999 12zm0 0h7.5" />
                    </svg>
                  )}
                </button>
              </div>
              <p className="text-xs text-zinc-600 mt-2 text-center">
                Press Enter to send · Shift+Enter for new line
              </p>
            </div>
          </div>
        </main>
      </div>

      {/* Project modal */}
      {modalProject !== null && (
        <ProjectModal
          project={modalProject === "new" ? null : modalProject}
          onClose={() => setModalProject(null)}
          onSaved={handleProjectSaved}
        />
      )}

      {/* Document generator modal — Change 4: also append doc message to chat */}
      {showDocGenerator && (
        <DocumentGeneratorModal
          project={activeProject}
          onClose={() => setShowDocGenerator(false)}
          onGenerated={(markdown, title) => {
            setShowDocGenerator(false);
            setDocViewer({ markdown, title });
            appendDocumentMessage(markdown, title);
          }}
        />
      )}

      {/* Feedback modal */}
      {showFeedback && (
        <FeedbackModal
          project={activeProject}
          onClose={() => setShowFeedback(false)}
        />
      )}

      {/* Document viewer — Change 4: supports editable mode */}
      {docViewer && (
        <DocumentViewer
          markdown={docViewer.markdown}
          title={docViewer.title}
          project={activeProject}
          editable={docViewer.editable}
          onClose={() => setDocViewer(null)}
          onSave={docViewer.editable ? handleDocumentSaved : undefined}
        />
      )}
    </>
  );
}
