// src/lib/supabaseBrowser.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

export const supabase = (): SupabaseClient => {
  if (!_client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    _client = createClient(url, anon, {
      auth: { persistSession: true, autoRefreshToken: true },
      // hilft auch bei SSR in Next.js-Umgebungen
      global: { fetch },
    });
  }
  return _client;
};
