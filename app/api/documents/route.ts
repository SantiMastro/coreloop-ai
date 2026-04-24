import { createServerClient } from "@/lib/supabase";

export async function GET() {
  try {
    const supabase = createServerClient();
    const { data, error } = await supabase
      .from("documents")
      .select("id, title, genre, doc_type, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return Response.json(data ?? []);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch documents";
    return Response.json({ error: message }, { status: 500 });
  }
}
