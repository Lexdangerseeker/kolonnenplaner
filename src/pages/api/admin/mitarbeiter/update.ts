// src/pages/api/admin/mitarbeiter/update.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";

function noStore(res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");
}

function getEnv(name: string, alt?: string) {
  return process.env[name] || (alt ? process.env[alt] : undefined) || "";
}

const SUPABASE_URL = getEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY  = getEnv("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_ROLE");

if (!SUPABASE_URL) {
  console.warn("[update.ts] SUPABASE_URL fehlt (oder NEXT_PUBLIC_SUPABASE_URL).");
}
if (!SERVICE_KEY) {
  console.warn("[update.ts] SUPABASE_SERVICE_ROLE_KEY fehlt (oder SUPABASE_SERVICE_ROLE).");
}

const sb = createClient(SUPABASE_URL, SERVICE_KEY || "invalid", { auth: { persistSession: false } });

const ALLOWED_FIELDS = [
  "name", "nachname", "aktiv", "pin",
  "mitarbeiternr", "steuer_id", "email",
  "tel", "mobil",
  "strasse", "hausnummer", "plz", "ort",
  "notiz",
  "geburtsdatum",
  "fuehrerschein_klassen",
  "iban", "bic",
  "notfall_name", "notfall_tel", "notfall_beziehung"
] as const;

type Patch = Partial<Record<(typeof ALLOWED_FIELDS)[number], any>>;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  noStore(res);
  if (req.method !== "PATCH" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const body = (typeof req.body === "string") ? JSON.parse(req.body) : (req.body || {});
    const id = String(body.id || "").trim();
    if (!id) return res.status(400).json({ ok:false, error: "id fehlt" });

    const patch: Patch = {};
    for (const k of ALLOWED_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body, k)) {
        (patch as any)[k] = body[k];
      }
    }

    // Normalisierung
    if (Object.prototype.hasOwnProperty.call(patch, "aktiv")) {
      patch.aktiv = !!patch.aktiv;
    }
    if (typeof patch.pin === "string") {
      const clean = patch.pin.replace(/\D/g, "");
      if (clean && (clean.length < 4 || clean.length > 6)) {
        return res.status(400).json({ ok:false, error: "PIN muss 4–6 Ziffern haben" });
      }
      patch.pin = clean || null;
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ ok:false, error: "Keine gültigen Felder im Patch" });
    }

    const { error } = await sb
      .from("mitarbeiter")
      .update(patch)
      .eq("id", id)
      .single();

    if (error) {
      return res.status(400).json({ ok:false, error: error.message });
    }
    return res.status(200).json({ ok:true });
  } catch (e:any) {
    return res.status(500).json({ ok:false, error: e?.message || String(e) });
  }
}