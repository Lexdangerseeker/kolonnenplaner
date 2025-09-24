// src/lib/supabaseBrowser.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

export const supabase = (): SupabaseClient => {
  if (_client) return _client;

  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anon = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

  if (!url || !anon) {
    throw new Error(
      [
        "Supabase im Browser nicht konfiguriert.",
        `NEXT_PUBLIC_SUPABASE_URL: ${url ? "(gesetzt)" : "(leer)"}`,
        `NEXT_PUBLIC_SUPABASE_ANON_KEY: ${anon ? "(gesetzt)" : "(leer/zu kurz)"}`,
        "Bitte .env.local prüfen (einzeilig, ohne Anführungszeichen) und den Dev-Server neu starten.",
      ].join("\n")
    );
  }

  _client = createClient(url, anon, {
    auth: { persistSession: true, autoRefreshToken: true },
    global: { fetch },
  });
  return _client;
};
