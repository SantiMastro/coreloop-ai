/* eslint-disable @typescript-eslint/no-require-imports */

const CHUNK_SIZE = 2000; // ~500 tokens
const OVERLAP = 200;    // ~50 token overlap

interface VoyageEmbedResponse {
  data?: { embedding: number[] }[];
}

function getVoyageClient() {
  const apiKey = process.env.VOYAGE_API_KEY;
  if (!apiKey) throw new Error("VOYAGE_API_KEY is not set in environment");
  // Use require to force CJS bundle — ESM bundle has directory import issues
  const { VoyageAIClient } = require("voyageai");
  return new VoyageAIClient({ apiKey }) as {
    embed(args: { input: string[]; model: string }): Promise<VoyageEmbedResponse>;
  };
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const client = getVoyageClient();
  const response = await client.embed({ input: [text], model: "voyage-3" });
  const embedding = response.data?.[0]?.embedding;
  if (!embedding) throw new Error("No embedding returned from Voyage AI");
  return embedding;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const client = getVoyageClient();
  const BATCH = 8;
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const response = await client.embed({ input: batch, model: "voyage-3" });
    for (const item of response.data ?? []) {
      results.push(item.embedding);
    }
  }
  return results;
}

export function chunkText(text: string): string[] {
  const paragraphs = text
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current.length + para.length + 2 > CHUNK_SIZE && current.length > 0) {
      chunks.push(current.trim());
      current = current.slice(-OVERLAP) + "\n\n" + para;
    } else {
      current += (current ? "\n\n" : "") + para;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  // Fallback: if text has no double-newline paragraphs, chunk by size
  if (chunks.length === 0 && text.trim()) {
    for (let i = 0; i < text.length; i += CHUNK_SIZE - OVERLAP) {
      chunks.push(text.slice(i, i + CHUNK_SIZE).trim());
    }
  }

  return chunks;
}
