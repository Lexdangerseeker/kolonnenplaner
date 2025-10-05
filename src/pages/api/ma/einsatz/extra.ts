// src/pages/api/ma/einsatz/extra.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  // Tages-Login aus Cookie prÃ¼fen
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

  const {
    baustelle_id,
    datum,               // YYYY-MM-DD (Pflicht)
    time_von = null,     // "HH:MM" optional
    time_bis = null,     // "HH:MM" optional
    qty_m3 = 0,          // Zahl (optional)
    material_text = "",  // freie Texteingabe, wir speichern in 'note'
  } = req.body || {};

  if (!baustelle_id || !datum) {
    return res.status(400).json({ error: "baustelle_id und datum sind erforderlich." });
  }

  const sb = getSupabaseAdmin();

  // Titel + Note bauen (Mitarbeitername fÃ¼r Nachweis)
  const title = "ZusÃ¤tzliche Arbeiten";
  const noteParts = [];
  if (material_text && String(material_text).trim()) {
    noteParts.push(`Material: ${String(material_text).trim()}`);
  }
  noteParts.push(`MA: ${sess.nachname}`);
  const note = noteParts.join(" | ");

  const ins = await sb.from("einsatz_extra").insert({
    baustelle_id,
    datum,
    time_von: time_von || null,
    time_bis: time_bis || null,
    qty_m3: Number(qty_m3) || 0,
    title,
    note,
  });

  if (ins.error) {
    return res.status(500).json({ error: ins.error.message });
  }

  return res.status(200).json({ ok: true, message: "Zusatzarbeit gespeichert." });
}
