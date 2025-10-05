import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Liefert einen Supabase-Admin-Client (Service Role Key).
 * Nutzt SUPABASE_URL oder NEXT_PUBLIC_SUPABASE_URL
 * sowie SUPABASE_SERVICE_ROLE_KEY oder SUPABASE_SERVICE_ROLE.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url =
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE ||
    "";

  if (!url) {
    throw new Error("[supabaseAdmin] SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL fehlt.");
  }
  if (!key) {
    throw new Error("[supabaseAdmin] SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SERVICE_ROLE fehlt.");
  }

  return createClient(url, key, {
    auth: { persistSession: false },
    global: { headers: { "x-client-info": "admin-server" } },
  });
}
