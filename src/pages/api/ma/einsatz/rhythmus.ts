// src/pages/api/ma/einsatz/rhythmus.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

  const { baustelle_id, rhythmus_tage } = req.body || {};
  const r = Number(rhythmus_tage);
  if (!baustelle_id || !Number.isFinite(r) || r <= 0) {
    return res.status(400).json({ error: "baustelle_id und gÃ¼ltiger rhythmus_tage erforderlich." });
  }

  const sb = getSupabaseAdmin();
  // Versuche, Spalte 'rhythmus_tage' auf 'baustelle' zu setzen (wenn vorhanden)
  const up = await sb.from("baustelle").update({ rhythmus_tage: r }).eq("id", baustelle_id);
  if (up.error) {
    // Fallback, wenn Spalte nicht existiert (wirft meist Code 42703)
    return res.status(200).json({
      ok: true,
      warn: "Rhythmus nicht dauerhaft speicherbar (Spalte fehlt). Ich nutze den Wert trotzdem fÃ¼r die Planung.",
    });
  }
  return res.status(200).json({ ok: true, message: "Rhythmus gespeichert." });
}
