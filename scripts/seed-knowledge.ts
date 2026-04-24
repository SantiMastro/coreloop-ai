import * as fs from "fs";
import * as path from "path";
import * as dotenv from "dotenv";

// Load .env.local before any env reads
dotenv.config({ path: path.resolve(__dirname, "../.env.local") });

import { createServerClient } from "../lib/supabase";
import { chunkText, generateEmbedding } from "../lib/embeddings";

const KNOWLEDGE_DIR = path.resolve(__dirname, "knowledge");

interface MetaJson {
  title: string;
  genre: string;
  doc_type: string;
}

async function getExistingTitles(supabase: ReturnType<typeof createServerClient>): Promise<Set<string>> {
  const { data } = await supabase.from("documents").select("title");
  return new Set((data ?? []).map((d: { title: string }) => d.title));
}

async function extractText(filePath: string): Promise<string> {
  if (!filePath.endsWith('.pdf')) {
    return fs.readFileSync(filePath, 'utf-8');
  }

  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs' as any);

  const buffer = fs.readFileSync(filePath);
  const data = new Uint8Array(buffer);

  const loadingTask = pdfjsLib.getDocument({
    data,
    worker: null,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
    disableRange: true,
    disableStream: true
  });

  const doc = await loadingTask.promise;
  let text = '';

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    text += content.items
      .map((item: any) => ('str' in item ? item.str : ''))
      .join(' ') + '\n';
  }

  return text;
}

async function seedFile(
  supabase: ReturnType<typeof createServerClient>,
  filePath: string,
  meta: MetaJson,
  existingTitles: Set<string>
): Promise<void> {
  if (existingTitles.has(meta.title)) {
    console.log(`  Skipping (already exists): ${meta.title}`);
    return;
  }

  const isPdf = filePath.endsWith(".pdf");
  if (isPdf) {
    console.log(`  Processing PDF: ${path.basename(filePath)}...`);
  } else {
    console.log(`  Processing: ${meta.title}...`);
  }

  const content = await extractText(filePath);
  if (!content.trim()) {
    console.log(`  Skipping (empty file): ${meta.title}`);
    return;
  }

  // Save document record
  const { data: doc, error: docError } = await supabase
    .from("documents")
    .insert({ title: meta.title, content, genre: meta.genre, doc_type: meta.doc_type })
    .select("id")
    .single();

  if (docError) {
    console.error(`  ERROR saving document: ${docError.message}`);
    return;
  }

  // Chunk and embed
  const chunks = chunkText(content);
  let saved = 0;

  for (let i = 0; i < chunks.length; i++) {
    process.stdout.write(`\r  Embedding chunk ${i + 1}/${chunks.length}...`);
    try {
      const embedding = await generateEmbedding(chunks[i]);
      const { error } = await supabase.from("document_chunks").insert({
        document_id: doc.id,
        content: chunks[i],
        chunk_index: i,
        embedding,
      });
      if (!error) saved++;
    } catch (err) {
      console.error(`\n  ERROR on chunk ${i}: ${(err as Error).message}`);
    }
  }

  console.log(`\r  ✓ ${meta.title}: ${saved}/${chunks.length} chunks saved.`);
}

async function main() {
  console.log("\n━━━ CoreLoop AI Knowledge Base Seeder ━━━\n");

  if (!process.env.VOYAGE_API_KEY) {
    console.error("ERROR: VOYAGE_API_KEY not found in .env.local");
    process.exit(1);
  }
  if (!process.env.SUPABASE_SECRET_KEY) {
    console.error("ERROR: SUPABASE_SECRET_KEY not found in .env.local");
    process.exit(1);
  }

  const supabase = createServerClient();
  const existingTitles = await getExistingTitles(supabase);
  console.log(`Found ${existingTitles.size} existing document(s) in Supabase.\n`);

  const files = fs
    .readdirSync(KNOWLEDGE_DIR)
    .filter((f) => f.endsWith(".txt") || f.endsWith(".pdf"));

  if (files.length === 0) {
    console.log("No .txt or .pdf files found in scripts/knowledge/. Nothing to seed.");
    return;
  }

  for (const file of files) {
    const filePath = path.join(KNOWLEDGE_DIR, file);
    const metaPath = filePath.replace(/\.(txt|pdf)$/, ".meta.json");

    if (!fs.existsSync(metaPath)) {
      console.warn(`  WARNING: No .meta.json for ${file} — skipping.`);
      continue;
    }

    const meta: MetaJson = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
    await seedFile(supabase, filePath, meta, existingTitles);
  }

  console.log("\n━━━ Seeding complete ━━━\n");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
