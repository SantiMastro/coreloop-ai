export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  // Document message fields (type === "document")
  type?: "document";
  documentId?: string;
  documentTitle?: string;
  documentContent?: string;
  documentPreview?: string;
}

export interface ProjectDocument {
  id: string;
  title: string;
  doc_type: string;
  created_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  projectId?: string; // undefined = General
  createdAt: number;
  updatedAt: number;
  isFavorite?: boolean;
}

export interface ProjectAttachment {
  documentId: string;
  title: string;
  filename: string;
  uploadedAt: number;
}

export interface Project {
  id: string;
  name: string;
  genre: string;
  platform: string;
  target: string;
  references: string;
  pillars: string;
  notes: string;
  decisions: string;
  documents?: ProjectDocument[];
  attachments?: ProjectAttachment[];
  createdAt: number;
  updatedAt: number;
}
