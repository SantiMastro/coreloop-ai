import { NextRequest } from "next/server";
import { createServerClient } from "@/lib/supabase";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const supabase = createServerClient();

    const { data: doc, error } = await supabase
      .from("documents")
      .select("id, title, content, genre, doc_type, created_at")
      .eq("id", id)
      .single();

    if (error || !doc) {
      return Response.json({ error: "Document not found" }, { status: 404 });
    }

    const { count } = await supabase
      .from("document_chunks")
      .select("*", { count: "exact", head: true })
      .eq("document_id", id);

    return Response.json({ ...doc, chunk_count: count ?? 0 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch document";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const supabase = createServerClient();
    const { error } = await supabase.from("documents").delete().eq("id", id);
    if (error) throw error;
    return Response.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Delete failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
