"use client";

import { Message } from "@/lib/types";

interface MessageBubbleProps {
  message: Message;
  onOpenDocumentEdit?: (msg: Message) => void;
  onGetAIFeedback?: (msg: Message) => void;
}

function renderMarkdown(text: string): string {
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, _lang, code) => {
    return `<pre><code>${code.trim()}</code></pre>`;
  });

  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");

  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/__(.+?)__/g, "<strong>$1</strong>");

  html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  html = html.replace(/_([^_\n]+)_/g, "<em>$1</em>");

  html = html.replace(/^---$/gm, "<hr>");

  html = html.replace(
    /((?:^[ \t]*[-*+] .+\n?)+)/gm,
    (block) => {
      const items = block
        .trim()
        .split("\n")
        .map((line) => `<li>${line.replace(/^[ \t]*[-*+] /, "").trim()}</li>`)
        .join("");
      return `<ul>${items}</ul>`;
    }
  );

  html = html.replace(
    /((?:^[ \t]*\d+\. .+\n?)+)/gm,
    (block) => {
      const items = block
        .trim()
        .split("\n")
        .map((line) =>
          `<li>${line.replace(/^[ \t]*\d+\. /, "").trim()}</li>`
        )
        .join("");
      return `<ol>${items}</ol>`;
    }
  );

  html = html.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");

  const blockTags = /^(<h[1-3]|<ul|<ol|<li|<pre|<blockquote|<hr)/;
  const lines = html.split("\n");
  const result: string[] = [];
  let inParagraph = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") {
      if (inParagraph) {
        result.push("</p>");
        inParagraph = false;
      }
    } else if (blockTags.test(trimmed)) {
      if (inParagraph) {
        result.push("</p>");
        inParagraph = false;
      }
      result.push(trimmed);
    } else {
      if (!inParagraph) {
        result.push("<p>");
        inParagraph = true;
      }
      result.push(trimmed);
    }
  }
  if (inParagraph) result.push("</p>");

  return result.join("\n");
}

// Document card — renders when message.type === "document"
function DocumentCard({ message, onOpenDocumentEdit, onGetAIFeedback }: {
  message: Message;
  onOpenDocumentEdit?: (msg: Message) => void;
  onGetAIFeedback?: (msg: Message) => void;
}) {
  const title = message.documentTitle ?? "Generated Document";
  const preview = message.documentPreview ?? "";

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] bg-zinc-800 border border-zinc-700 rounded-2xl rounded-tl-sm overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-700 bg-zinc-750">
          <div className="w-7 h-7 bg-violet-600/20 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-zinc-200 truncate">{title}</p>
            <p className="text-[11px] text-zinc-500">Document generated</p>
          </div>
        </div>

        {/* Preview */}
        {preview && (
          <div className="px-4 py-3 border-b border-zinc-700/50">
            <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3">
              {preview.replace(/[#*`_>]/g, "").replace(/\n+/g, " ").slice(0, 200)}
              {preview.length > 200 ? "…" : ""}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 px-4 py-3">
          <button
            onClick={() => onOpenDocumentEdit?.(message)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white text-xs rounded-lg transition-colors font-medium"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125" />
            </svg>
            Open &amp; Edit
          </button>
          <button
            onClick={() => onGetAIFeedback?.(message)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-xs rounded-lg transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Get AI Feedback
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MessageBubble({ message, onOpenDocumentEdit, onGetAIFeedback }: MessageBubbleProps) {
  // Change 4: render document cards
  if (message.type === "document") {
    return (
      <DocumentCard
        message={message}
        onOpenDocumentEdit={onOpenDocumentEdit}
        onGetAIFeedback={onGetAIFeedback}
      />
    );
  }

  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[75%] bg-violet-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] bg-zinc-800 text-zinc-100 rounded-2xl rounded-tl-sm px-4 py-3 text-sm">
        <div
          className="prose-dark"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(message.content) }}
        />
      </div>
    </div>
  );
}
