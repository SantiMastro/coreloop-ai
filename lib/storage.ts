import { ChatSession, Message, Project, ProjectDocument } from "./types";

const API_KEY_STORAGE = "coreloop_api_key";
const CHATS_STORAGE = "coreloop_chats";
const PROJECTS_STORAGE = "coreloop_projects";

// ── API Key ──────────────────────────────────────────────────────────────────

export function getApiKey(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(API_KEY_STORAGE);
}

export function saveApiKey(key: string): void {
  localStorage.setItem(API_KEY_STORAGE, key);
}

export function clearApiKey(): void {
  localStorage.removeItem(API_KEY_STORAGE);
}

// ── Projects ──────────────────────────────────────────────────────────────────

export function getAllProjects(): Project[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getProjectById(id: string): Project | null {
  return getAllProjects().find((p) => p.id === id) ?? null;
}

export function saveProject(project: Project): void {
  const projects = getAllProjects();
  const idx = projects.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    projects[idx] = project;
  } else {
    projects.unshift(project);
  }
  localStorage.setItem(PROJECTS_STORAGE, JSON.stringify(projects));
}

export function deleteProject(id: string): void {
  const projects = getAllProjects().filter((p) => p.id !== id);
  localStorage.setItem(PROJECTS_STORAGE, JSON.stringify(projects));
}

export function createNewProject(): Project {
  return {
    id: crypto.randomUUID(),
    name: "",
    genre: "",
    platform: "",
    target: "",
    references: "",
    pillars: "",
    notes: "",
    decisions: "",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function addDocumentToProject(projectId: string, doc: ProjectDocument): void {
  const project = getProjectById(projectId);
  if (!project) return;
  saveProject({
    ...project,
    documents: [...(project.documents ?? []), doc],
    updatedAt: Date.now(),
  });
}

// ── Chats ─────────────────────────────────────────────────────────────────────

export function getAllChats(): ChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CHATS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getChatById(id: string): ChatSession | null {
  const chats = getAllChats();
  return chats.find((c) => c.id === id) ?? null;
}

export function saveChat(session: ChatSession): void {
  const chats = getAllChats();
  const idx = chats.findIndex((c) => c.id === session.id);
  if (idx >= 0) {
    chats[idx] = session;
  } else {
    chats.unshift(session);
  }
  localStorage.setItem(CHATS_STORAGE, JSON.stringify(chats));
}

export function deleteChat(id: string): void {
  const chats = getAllChats().filter((c) => c.id !== id);
  localStorage.setItem(CHATS_STORAGE, JSON.stringify(chats));
}

export function toggleFavoriteChat(id: string): void {
  const chats = getAllChats();
  const idx = chats.findIndex((c) => c.id === id);
  if (idx >= 0) {
    chats[idx] = { ...chats[idx], isFavorite: !chats[idx].isFavorite };
    localStorage.setItem(CHATS_STORAGE, JSON.stringify(chats));
  }
}

export function updateDocumentContent(chatId: string, messageId: string, newContent: string): void {
  const chats = getAllChats();
  const chatIdx = chats.findIndex((c) => c.id === chatId);
  if (chatIdx < 0) return;
  const msgIdx = chats[chatIdx].messages.findIndex((m) => m.id === messageId);
  if (msgIdx < 0) return;
  chats[chatIdx].messages[msgIdx] = {
    ...chats[chatIdx].messages[msgIdx],
    documentContent: newContent,
    documentPreview: newContent.slice(0, 300),
  };
  localStorage.setItem(CHATS_STORAGE, JSON.stringify(chats));
}

export function createNewChat(projectId?: string): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: "New Chat",
    messages: [],
    projectId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function appendMessage(
  session: ChatSession,
  message: Message
): ChatSession {
  const updated: ChatSession = {
    ...session,
    messages: [...session.messages, message],
    updatedAt: Date.now(),
    title:
      session.messages.length === 0 && message.role === "user"
        ? message.content.slice(0, 40)
        : session.title,
  };
  saveChat(updated);
  return updated;
}

export function updateLastMessage(
  session: ChatSession,
  content: string
): ChatSession {
  const messages = [...session.messages];
  if (messages.length === 0) return session;
  messages[messages.length - 1] = {
    ...messages[messages.length - 1],
    content,
  };
  const updated: ChatSession = { ...session, messages, updatedAt: Date.now() };
  saveChat(updated);
  return updated;
}
