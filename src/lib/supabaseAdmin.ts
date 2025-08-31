// src/lib/supabaseAdmin.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  // Fallback: SUPABASE_URL oder NEXT_PUBLIC_SUPABASE_URL akzeptieren
  const url = (
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE?.trim();

  if (!url || !key) {
    throw new Error(
      "❌ SUPABASE_URL/NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SERVICE_ROLE fehlt (.env.local / Vercel ENVs prüfen)",
    );
  }

  if (!client) {
    client = createClient(url, key, {
      auth: {
        persistSession: false, // auf dem Server: keine Session speichern
        autoRefreshToken: false, // auf dem Server nicht nötig
      },
    });
  }
  return client;
}
