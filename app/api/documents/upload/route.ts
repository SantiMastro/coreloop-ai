import { NextRequest } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { chunkText, generateEmbedding } from "@/lib/embeddings";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const title = (formData.get("title") as string | null)?.trim();
    const genre = (formData.get("genre") as string | null) ?? "";
    const docType = (formData.get("doc_type") as string | null) ?? "";

    if (!file || !title) {
      return Response.json({ error: "Missing file or title" }, { status: 400 });
    }

    // Extract text from file
    let content: string;
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    if (isPdf) {
      const buffer = Buffer.from(await file.arrayBuffer());
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require("pdf-parse");
      const parsed = await pdfParse(buffer);
      content = parsed.text as string;
    } else {
      content = await file.text();
    }

    if (!content.trim()) {
      return Response.json({ error: "Could not extract text from file" }, { status: 400 });
    }

    // Save document record
    const supabase = createServerClient();
    const { data: doc, error: docError } = await supabase
      .from("documents")
      .insert({
        title,
        content,
        genre: genre || null,
        doc_type: docType || null,
      })
      .select("id")
      .single();

    if (docError) throw docError;

    // Chunk and embed
    const chunks = chunkText(content);
    let savedChunks = 0;

    for (let i = 0; i < chunks.length; i++) {
      try {
        const embedding = await generateEmbedding(chunks[i]);
        const { error: chunkError } = await supabase.from("document_chunks").insert({
          document_id: doc.id,
          content: chunks[i],
          chunk_index: i,
          embedding,
        });
        if (!chunkError) savedChunks++;
      } catch {
        // Continue on individual chunk failure
      }
    }

    return Response.json({ id: doc.id, chunks: savedChunks, total: chunks.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
