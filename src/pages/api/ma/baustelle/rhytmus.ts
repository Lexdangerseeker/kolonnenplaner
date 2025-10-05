// src/pages/api/ma/baustelle/rhythmus.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

type Body = { baustelle_id?: string; rhythmus_tage?: number };

const ALLOWED = new Set([7, 14, 21, 28]);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    // MA-Session prÃ¼fen (PIN-Login)
    const sess = verify(getCookie(req, "ma_sess") || undefined);
    if (!sess) return res.status(401).json({ error: "Nicht angemeldet." });

    const { baustelle_id, rhythmus_tage } = (req.body || {}) as Body;
    if (!baustelle_id) return res.status(400).json({ error: "baustelle_id fehlt." });
    if (!ALLOWED.has(Number(rhythmus_tage))) {
      return res.status(400).json({ error: "rhythmus_tage muss 7/14/21/28 sein." });
    }

    const sb = getSupabaseAdmin();

    // Spalte vorhanden? (falls nicht, klare Fehlermeldung)
    const colCheck = await sb.from("baustelle").select("rhythmus_tage").limit(1);
    if (colCheck.error && /column .*rhythmus_tage/i.test(colCheck.error.message)) {
      return res.status(428).json({
        error:
          "Spalte 'baustelle.rhythmus_tage' fehlt. Bitte SQL ausfÃ¼hren (siehe Anleitung).",
      });
    }

    const upd = await sb
      .from("baustelle")
      .update({ rhythmus_tage: Number(rhythmus_tage) })
      .eq("id", baustelle_id);
    if (upd.error) return res.status(502).json({ error: upd.error.message });

    // Optionales Ã„nderungsprotokoll â€“ wenn es die Tabelle gibt
    const logTry = await sb
      .from("baustelle_log")
      .insert({
        baustelle_id,
        action: "set_rhythmus",
        value: String(rhythmus_tage),
        by_ma_id: sess.uid ?? null,
        at: new Date().toISOString(),
      });
    // Ignorieren, wenn es die Tabelle nicht gibt
    // (kein throw)

    return res.status(200).json({ ok: true, baustelle_id, rhythmus_tage });
  } catch (e: any) {
    console.error("POST /api/ma/baustelle/rhythmus error:", e?.message || e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
