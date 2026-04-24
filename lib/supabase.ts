import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY!;

// Browser client — safe to use in client components and server components
export const supabase = createClient(supabaseUrl, supabasePublishableKey);

// Server-only client — only use inside API routes (app/api/**)
// Never import this in client components
export function createServerClient() {
  return createClient(supabaseUrl, supabaseSecretKey);
}
