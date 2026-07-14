import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Null when env vars are missing so the app can render a setup notice
// instead of crashing during SSR or first paint.
export const supabase: SupabaseClient | null =
  url && anonKey && !url.includes("YOUR-PROJECT") ? createClient(url, anonKey) : null;
