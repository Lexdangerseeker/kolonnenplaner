// src/pages/api/ma/extra/list.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const einsatz_id = (req.query.einsatz_id as string) || "";
    if (!einsatz_id) return res.status(400).json({ error: "einsatz_id fehlt" });

    const sb = getSupabaseAdmin();
    const sel = await sb
      .from("einsatz_extra")
      .select("id, datum, time_von, time_bis, beschreibung, schnittgut_m3, mitarbeiter_anzahl, created_at")
      .eq("einsatz_id", einsatz_id)
      .order("created_at", { ascending: false });

    if (sel.error) return res.status(400).json({ error: sel.error.message });
    return res.status(200).json({ rows: sel.data || [] });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
