"use client";

import { useState, useRef } from "react";
import { getApiKey, addDocumentToProject } from "@/lib/storage";
import { Project } from "@/lib/types";
import type { Paragraph, Table, TextRun as TextRunType } from "docx";

// ── DOCX export ────────────────────────────────────────────────────────────────

async function exportToDocx(markdown: string, title: string, projectName?: string) {
  const {
    Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
    HeadingLevel, AlignmentType, WidthType, BorderStyle, ShadingType,
    Header, Footer, PageNumber,
  } = await import("docx");
  const { saveAs } = await import("file-saver");

  // Inline text parser → TextRun[]
  function parseRuns(text: string, opts: { color?: string; shading?: boolean } = {}): TextRunType[] {
    const runs: TextRunType[] = [];
    const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|_[^_]+_)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        runs.push(new TextRun({ text: text.slice(last, m.index), color: opts.color }));
      }
      const raw = m[0];
      if (raw.startsWith("`")) {
        runs.push(new TextRun({ text: raw.slice(1, -1), font: "Courier New", color: "8B0000", size: 18 }));
      } else if (raw.startsWith("**") || raw.startsWith("__")) {
        runs.push(new TextRun({ text: raw.slice(2, -2), bold: true, color: opts.color }));
      } else {
        runs.push(new TextRun({ text: raw.slice(1, -1), italics: true, color: opts.color }));
      }
      last = m.index + raw.length;
    }
    if (last < text.length) runs.push(new TextRun({ text: text.slice(last), color: opts.color }));
    return runs.length ? runs : [new TextRun({ text, color: opts.color })];
  }

  // Markdown → docx element array
  function parse(md: string): (Paragraph | Table)[] {
    const elements: (Paragraph | Table)[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const lines = md.split("\n");
    let i = 0;
    let blockType: "none" | "programmer" | "artist" = "none";

    while (i < lines.length) {
      const line = lines[i];

      // Code block
      if (line.trimStart().startsWith("```")) {
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trimStart().startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        elements.push(new Paragraph({
          children: [new TextRun({ text: codeLines.join("\n"), font: "Courier New", size: 18 })],
          shading: { type: ShadingType.CLEAR, fill: "F5F5F5" },
          spacing: { before: 100, after: 100 },
          border: {
            top: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            left: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
            right: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" },
          },
        }));
        i++;
        blockType = "none";
        continue;
      }

      // Table
      if (line.includes("|") && lines[i + 1]?.match(/^\s*\|[-| :]+\|\s*$/)) {
        const headers = line.split("|").map(c => c.trim()).filter(Boolean);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].includes("|")) {
          rows.push(lines[i].split("|").map(c => c.trim()).filter(Boolean));
          i++;
        }
        const headerRow = new TableRow({
          children: headers.map(h => new TableCell({
            children: [new Paragraph({ children: parseRuns(h), style: "tableHeader" })],
            shading: { type: ShadingType.CLEAR, fill: "E8E8E8" },
            width: { size: Math.floor(9000 / Math.max(headers.length, 1)), type: WidthType.DXA },
          })),
        });
        const dataRows = rows.map(row => new TableRow({
          children: row.map(cell => new TableCell({
            children: [new Paragraph({ children: parseRuns(cell) })],
            width: { size: Math.floor(9000 / Math.max(headers.length, 1)), type: WidthType.DXA },
          })),
        }));
        elements.push(new Table({ rows: [headerRow, ...dataRows], width: { size: 9000, type: WidthType.DXA } }));
        blockType = "none";
        continue;
      }

      // HR
      if (/^(---+|===+|\*\*\*+)$/.test(line.trim())) {
        elements.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" } } }));
        i++;
        blockType = "none";
        continue;
      }

      // Programmer block header
      if (line.startsWith("💻")) {
        blockType = "programmer";
        elements.push(new Paragraph({
          children: parseRuns(line, { color: "1A56DB" }),
          shading: { type: ShadingType.CLEAR, fill: "EBF5FB" },
          spacing: { before: 80, after: 40 },
        }));
        i++;
        continue;
      }

      // Artist block header
      if (line.startsWith("🎨")) {
        blockType = "artist";
        elements.push(new Paragraph({
          children: parseRuns(line, { color: "7E22CE" }),
          shading: { type: ShadingType.CLEAR, fill: "F5F3FF" },
          spacing: { before: 80, after: 40 },
        }));
        i++;
        continue;
      }

      // Empty line ends block shading
      if (line.trim() === "") {
        blockType = "none";
        i++;
        continue;
      }

      // Headings
      const h1 = line.match(/^# (.+)/);
      if (h1) { elements.push(new Paragraph({ text: h1[1], heading: HeadingLevel.HEADING_1 })); i++; blockType = "none"; continue; }
      const h2 = line.match(/^## (.+)/);
      if (h2) { elements.push(new Paragraph({ text: h2[1], heading: HeadingLevel.HEADING_2 })); i++; blockType = "none"; continue; }
      const h3 = line.match(/^### (.+)/);
      if (h3) { elements.push(new Paragraph({ text: h3[1], heading: HeadingLevel.HEADING_3 })); i++; continue; }
      const h4 = line.match(/^#### (.+)/);
      if (h4) { elements.push(new Paragraph({ text: h4[1], heading: HeadingLevel.HEADING_4 })); i++; continue; }

      // Unordered list
      if (/^[-*+] /.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*+] /.test(lines[i])) {
          items.push(lines[i].replace(/^[-*+] /, ""));
          i++;
        }
        items.forEach(item => elements.push(new Paragraph({
          children: [new TextRun("• "), ...parseRuns(item)],
          indent: { left: 360 },
        })));
        continue;
      }

      // Ordered list
      if (/^\d+\. /.test(line)) {
        let n = 1;
        while (i < lines.length && /^\d+\. /.test(lines[i])) {
          const text = lines[i].replace(/^\d+\. /, "");
          elements.push(new Paragraph({
            children: [new TextRun(`${n}. `), ...parseRuns(text)],
            indent: { left: 360 },
          }));
          n++;
          i++;
        }
        continue;
      }

      // Blockquote
      if (line.startsWith("> ")) {
        elements.push(new Paragraph({
          children: parseRuns(line.slice(2), { color: "666666" }),
          indent: { left: 720 },
          border: { left: { style: BorderStyle.SINGLE, size: 4, color: "7C3AED" } },
        }));
        i++;
        continue;
      }

      // Paragraph (possibly inside a role block)
      const shading = blockType === "programmer"
        ? { type: ShadingType.CLEAR, fill: "EBF5FB" }
        : blockType === "artist"
        ? { type: ShadingType.CLEAR, fill: "F5F3FF" }
        : undefined;
      const color = blockType === "programmer" ? "1A3A6B"
        : blockType === "artist" ? "4C1D95"
        : undefined;

      elements.push(new Paragraph({
        children: parseRuns(line, { color }),
        ...(shading ? { shading } : {}),
        spacing: { after: 80 },
      }));
      i++;
    }
    return elements;
  }

  const date = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const safeTitle = title.replace(/[/\\?%*:|"<>]/g, "-");

  const doc = new Document({
    styles: {
      default: {
        heading1: { run: { size: 28, bold: true, color: "1A1A2E" } },
        heading2: { run: { size: 22, bold: true, color: "2D2D44" } },
        heading3: { run: { size: 20, bold: true, color: "3D3D55" } },
        heading4: { run: { size: 18, bold: true } },
      },
    },
    sections: [{
      properties: {
        page: { margin: { top: 1417, right: 1417, bottom: 1417, left: 1417 } },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [new TextRun({ text: "CoreLoop AI", color: "888888", size: 16 })],
            border: { bottom: { style: BorderStyle.SINGLE, size: 1, color: "DDDDDD" } },
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: `${projectName ?? "CoreLoop AI"} · ${date} · Page `, color: "888888", size: 16 }),
              new TextRun({ children: [PageNumber.CURRENT], color: "888888", size: 16 }),
            ],
          })],
        }),
      },
      children: [
        // Title page block
        new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
        projectName ? new Paragraph({
          children: [new TextRun({ text: projectName, color: "666666", size: 22 })],
          spacing: { before: 120 },
        }) : new Paragraph({ text: "" }),
        new Paragraph({
          children: [new TextRun({ text: date, color: "888888", size: 18 })],
          spacing: { before: 60, after: 400 },
        }),
        ...parse(markdown),
      ],
    }],
  });

  const blob = await Packer.toBlob(doc);
  const filename = `${safeTitle.slice(0, 60)}-${new Date().toISOString().slice(0, 10)}.docx`;
  saveAs(blob, filename);
}

// ── Minimal markdown renderer ──────────────────────────────────────────────────

function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|_[^_]+_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const raw = m[0];
    if (raw.startsWith("`")) {
      parts.push(<code key={key++} className="bg-zinc-800 text-violet-300 px-1.5 py-0.5 rounded text-[0.8em] font-mono">{raw.slice(1, -1)}</code>);
    } else if (raw.startsWith("**") || raw.startsWith("__")) {
      parts.push(<strong key={key++} className="font-semibold text-zinc-100">{raw.slice(2, -2)}</strong>);
    } else {
      parts.push(<em key={key++} className="italic text-zinc-300">{raw.slice(1, -1)}</em>);
    }
    last = m.index + raw.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function MarkdownContent({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      nodes.push(
        <div key={key++} className="my-4 rounded-lg overflow-hidden border border-zinc-700">
          {lang && (
            <div className="bg-zinc-800 px-4 py-1 text-xs text-zinc-500 font-mono border-b border-zinc-700">{lang}</div>
          )}
          <pre className="bg-zinc-900 px-4 py-3 overflow-x-auto text-sm text-zinc-300 font-mono leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      i++;
      continue;
    }

    // Table
    if (line.includes("|") && lines[i + 1]?.match(/^\s*\|[-| :]+\|\s*$/)) {
      const headers = line.split("|").map(c => c.trim()).filter(Boolean);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|")) {
        rows.push(lines[i].split("|").map(c => c.trim()).filter(Boolean));
        i++;
      }
      nodes.push(
        <div key={key++} className="my-4 overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-zinc-700">
                {headers.map((h, hi) => (
                  <th key={hi} className="text-left px-3 py-2 text-zinc-300 font-semibold bg-zinc-800/60">{renderInline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="border-b border-zinc-800/60 hover:bg-zinc-800/30 transition-colors">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2 text-zinc-400">{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // HR
    if (/^(---+|===+|\*\*\*+)$/.test(line.trim())) {
      nodes.push(<hr key={key++} className="my-6 border-zinc-700" />);
      i++; continue;
    }

    // Headings
    const h1 = line.match(/^# (.+)/);
    if (h1) { nodes.push(<h1 key={key++} className="text-2xl font-bold text-zinc-100 mt-8 mb-3 first:mt-0">{renderInline(h1[1])}</h1>); i++; continue; }
    const h2 = line.match(/^## (.+)/);
    if (h2) { nodes.push(<h2 key={key++} className="text-lg font-semibold text-zinc-200 mt-6 mb-2 pb-1 border-b border-zinc-800">{renderInline(h2[1])}</h2>); i++; continue; }
    const h3 = line.match(/^### (.+)/);
    if (h3) { nodes.push(<h3 key={key++} className="text-base font-semibold text-zinc-200 mt-5 mb-2">{renderInline(h3[1])}</h3>); i++; continue; }
    const h4 = line.match(/^#### (.+)/);
    if (h4) { nodes.push(<h4 key={key++} className="text-sm font-semibold text-zinc-300 mt-4 mb-1">{renderInline(h4[1])}</h4>); i++; continue; }

    // Unordered list block
    if (/^[-*+] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+] /.test(lines[i])) { items.push(lines[i].replace(/^[-*+] /, "")); i++; }
      nodes.push(
        <ul key={key++} className="my-3 space-y-1 pl-5">
          {items.map((item, ii) => <li key={ii} className="text-zinc-400 text-sm leading-relaxed list-disc">{renderInline(item)}</li>)}
        </ul>
      );
      continue;
    }

    // Ordered list block
    if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) { items.push(lines[i].replace(/^\d+\. /, "")); i++; }
      nodes.push(
        <ol key={key++} className="my-3 space-y-1 pl-5">
          {items.map((item, ii) => <li key={ii} className="text-zinc-400 text-sm leading-relaxed list-decimal">{renderInline(item)}</li>)}
        </ol>
      );
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      nodes.push(
        <blockquote key={key++} className="my-3 pl-4 border-l-2 border-violet-600 text-zinc-500 italic text-sm">
          {renderInline(line.slice(2))}
        </blockquote>
      );
      i++; continue;
    }

    // Empty line
    if (line.trim() === "") { i++; continue; }

    // Paragraph
    nodes.push(<p key={key++} className="text-zinc-400 text-sm leading-relaxed my-2">{renderInline(line)}</p>);
    i++;
  }

  return <>{nodes}</>;
}

// ── Toast ────────────────────────────────────────────────────────────────────

function Toast({ message }: { message: string }) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-zinc-800 border border-zinc-700 text-zinc-200 text-sm px-4 py-2.5 rounded-xl shadow-xl">
      {message}
    </div>
  );
}

// ── Markdown → plain HTML for print ──────────────────────────────────────────

function markdownToHtml(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let i = 0;

  function esc(t: string) {
    return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function inlineHtml(text: string): string {
    return esc(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/__([^_]+)__/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/_([^_]+)_/g, "<em>$1</em>");
  }

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) { codeLines.push(esc(lines[i])); i++; }
      out.push(`<pre><code>${codeLines.join("\n")}</code></pre>`);
      i++; continue;
    }

    if (line.includes("|") && lines[i + 1]?.match(/^\s*\|[-| :]+\|\s*$/)) {
      const headers = line.split("|").map(c => c.trim()).filter(Boolean);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|")) { rows.push(lines[i].split("|").map(c => c.trim()).filter(Boolean)); i++; }
      out.push("<table><thead><tr>" + headers.map(h => `<th>${inlineHtml(h)}</th>`).join("") + "</tr></thead><tbody>");
      rows.forEach(row => { out.push("<tr>" + row.map(c => `<td>${inlineHtml(c)}</td>`).join("") + "</tr>"); });
      out.push("</tbody></table>");
      continue;
    }

    if (/^(---+|===+|\*\*\*+)$/.test(line.trim())) { out.push("<hr>"); i++; continue; }

    const h1 = line.match(/^# (.+)/); if (h1) { out.push(`<h1>${inlineHtml(h1[1])}</h1>`); i++; continue; }
    const h2 = line.match(/^## (.+)/); if (h2) { out.push(`<h2>${inlineHtml(h2[1])}</h2>`); i++; continue; }
    const h3 = line.match(/^### (.+)/); if (h3) { out.push(`<h3>${inlineHtml(h3[1])}</h3>`); i++; continue; }
    const h4 = line.match(/^#### (.+)/); if (h4) { out.push(`<h4>${inlineHtml(h4[1])}</h4>`); i++; continue; }

    if (/^[-*+] /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+] /.test(lines[i])) { items.push(inlineHtml(lines[i].replace(/^[-*+] /, ""))); i++; }
      out.push("<ul>" + items.map(it => `<li>${it}</li>`).join("") + "</ul>");
      continue;
    }

    if (/^\d+\. /.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) { items.push(inlineHtml(lines[i].replace(/^\d+\. /, ""))); i++; }
      out.push("<ol>" + items.map(it => `<li>${it}</li>`).join("") + "</ol>");
      continue;
    }

    if (line.startsWith("> ")) { out.push(`<blockquote>${inlineHtml(line.slice(2))}</blockquote>`); i++; continue; }
    if (line.trim() === "") { i++; continue; }
    out.push(`<p>${inlineHtml(line)}</p>`);
    i++;
  }
  return out.join("\n");
}

// ── Main component ────────────────────────────────────────────────────────────

interface DocumentViewerProps {
  markdown: string;
  title: string;
  project: Project | null;
  onClose: () => void;
  editable?: boolean;
  onSave?: (newContent: string) => void;
}

export default function DocumentViewer({ markdown, title, project, onClose, editable, onSave }: DocumentViewerProps) {
  const [docTitle, setDocTitle] = useState(title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<"preview" | "edit">(editable ? "edit" : "preview");
  const [editContent, setEditContent] = useState(markdown);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showToast(msg: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }

  function handleCopy() {
    const content = viewMode === "edit" ? editContent : markdown;
    navigator.clipboard.writeText(content).then(() => showToast("Copied to clipboard"));
  }

  function handleSaveEdit() {
    if (onSave) {
      onSave(editContent);
    }
  }

  async function handleExportDocx() {
    try {
      await exportToDocx(markdown, docTitle, project?.name);
    } catch {
      showToast("Export failed — please try again");
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const fd = new FormData();
      const blob = new Blob([markdown], { type: "text/plain" });
      fd.append("file", blob, `${docTitle}.txt`);
      fd.append("title", docTitle);
      fd.append("genre", project?.genre ?? "all");
      fd.append("doc_type", "user_upload");

      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        // Attach to project in localStorage
        if (project?.id && data?.id) {
          addDocumentToProject(project.id, {
            id: data.id,
            title: docTitle,
            doc_type: "user_upload",
            created_at: new Date().toISOString(),
          });
        }
        showToast(project ? "Document saved to project and library" : "Document saved to library");
      } else {
        showToast("Save failed");
      }
    } catch {
      showToast("Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
      {/* Toolbar */}
      <div className="flex-shrink-0 flex items-center gap-3 px-6 py-3 border-b border-zinc-800 bg-zinc-900">
        {/* Title */}
        <div className="flex-1 min-w-0">
          {editingTitle ? (
            <input
              autoFocus
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              onBlur={() => setEditingTitle(false)}
              onKeyDown={(e) => { if (e.key === "Enter") setEditingTitle(false); }}
              className="bg-zinc-800 border border-violet-500 text-zinc-100 text-sm font-medium rounded px-2 py-1 w-full focus:outline-none"
            />
          ) : (
            <button
              onClick={() => setEditingTitle(true)}
              className="text-sm font-medium text-zinc-200 hover:text-zinc-100 truncate max-w-full text-left group flex items-center gap-1.5"
            >
              {docTitle}
              <svg className="w-3 h-3 text-zinc-600 group-hover:text-zinc-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
          )}
        </div>

        {/* Preview / Edit toggle */}
        {editable && (
          <div className="flex items-center gap-0.5 bg-zinc-800 rounded-lg p-0.5 border border-zinc-700">
            <button
              onClick={() => setViewMode("preview")}
              className={`px-3 py-1 rounded-md text-xs transition-colors ${viewMode === "preview" ? "bg-zinc-700 text-zinc-200" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Preview
            </button>
            <button
              onClick={() => setViewMode("edit")}
              className={`px-3 py-1 rounded-md text-xs transition-colors ${viewMode === "edit" ? "bg-zinc-700 text-zinc-200" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              Edit
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Save Changes (edit mode only) */}
          {editable && viewMode === "edit" && onSave && (
            <button
              onClick={handleSaveEdit}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-violet-600 hover:bg-violet-500 text-white transition-colors font-medium"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              Save Changes
            </button>
          )}
          {/* Copy */}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors border border-zinc-700"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            Copy
          </button>

          {/* Export DOCX */}
          <button
            onClick={handleExportDocx}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors border border-zinc-700"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export DOCX
          </button>

          {/* Save to Project & Library */}
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-violet-400 hover:text-violet-300 hover:bg-violet-950/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors border border-violet-800/50"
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
            {project ? "Save to Project & Library" : "Save to Library"}
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors ml-1"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Document content */}
      <div className="flex-1 overflow-y-auto bg-zinc-950">
        {viewMode === "edit" ? (
          <div className="h-full flex flex-col max-w-4xl mx-auto px-6 py-6">
            <p className="text-xs text-zinc-500 mb-2">Edit markdown directly — click Save Changes to apply and request AI review.</p>
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="flex-1 w-full bg-zinc-900 border border-zinc-700 rounded-xl px-5 py-4 text-sm text-zinc-200 font-mono leading-relaxed resize-none focus:outline-none focus:border-zinc-500 transition-colors"
              spellCheck={false}
            />
          </div>
        ) : (
          <div className="max-w-3xl mx-auto px-8 py-10">
            <MarkdownContent markdown={markdown} />
          </div>
        )}
      </div>

      {toast && <Toast message={toast} />}
    </div>
  );
}
