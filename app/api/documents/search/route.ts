import { NextRequest } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { generateEmbedding } from "@/lib/embeddings";

export async function POST(req: NextRequest) {
  try {
    const { query, genre } = await req.json();
    if (!query) {
      return Response.json({ error: "Missing query" }, { status: 400 });
    }

    const embedding = await generateEmbedding(query);
    const supabase = createServerClient();
    const { data, error } = await supabase.rpc("match_chunks", {
      query_embedding: embedding,
      match_threshold: 0.7,
      match_count: 5,
      filter_genre: genre ?? null,
    });

    if (error) throw error;
    return Response.json(data ?? []);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
