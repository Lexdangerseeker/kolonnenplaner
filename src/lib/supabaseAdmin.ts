// src/lib/supabaseAdmin.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

/**
 * Liest eine ENV-Variable, trimmt Whitespace und filtert offensichtliche
 * Fehlwerte (z. B. versehentlich eingefügte CLI-Kommandos).
 */
function readEnv(name: string): string | undefined {
  const v = process.env[name];
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  if (!trimmed) return undefined;

  // Wenn jemand z. B. "vercel env add SUPABASE_SERVICE_ROLE" als Wert gespeichert hat:
  if (/^\s*vercel\s+env\s+add\s+/i.test(trimmed)) return undefined;

  return trimmed;
}

/** Erwartet eine typische Supabase-URL: https://<project-ref>.supabase.co */
function isValidSupabaseUrl(url: string): boolean {
  // Nur https und *.supabase.co zulassen (Project URL aus Supabase → Settings → API)
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url);
}

export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;

  // Server-URL primär aus SUPABASE_URL, Fallback auf NEXT_PUBLIC_SUPABASE_URL
  const url =
    readEnv("SUPABASE_URL") ?? readEnv("NEXT_PUBLIC_SUPABASE_URL");

  const serviceRole = readEnv("SUPABASE_SERVICE_ROLE");

  if (!url) {
    throw new Error(
      "Supabase URL fehlt. Bitte SUPABASE_URL (oder ersatzweise NEXT_PUBLIC_SUPABASE_URL) setzen, z. B. https://<project-ref>.supabase.co"
    );
  }
  if (!isValidSupabaseUrl(url)) {
    throw new Error(
      `Supabase URL sieht ungültig aus: "${url}". Erwartet wird https://<project-ref>.supabase.co (siehe Supabase → Settings → API).`
    );
  }
  if (!serviceRole) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE fehlt. Dies ist der Service-Role Key (nur serverseitig verwenden, niemals mit NEXT_PUBLIC_)."
    );
  }
  if (/\s/.test(serviceRole)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE enthält Leerzeichen/Zeilenumbrüche. Bitte exakten Key aus Supabase → Settings → API verwenden."
    );
  }
  if (serviceRole.length < 20) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE wirkt zu kurz. Bitte den vollständigen Service-Role Key eintragen."
    );
  }

  adminClient = createClient(url, serviceRole, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: { "X-Client-Info": "kolonnenplaner-admin" },
    },
  });

  return adminClient;
}
