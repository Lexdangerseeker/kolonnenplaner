
// src/pages/api/admin/zeiten/export.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();

    // Beispiel-Export: EinsÃƒÂ¤tze mit Baustellen-Namen
    const { data, error } = await sb
      .from("einsatz")
      .select(`
        id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, status,
        schnittgut_sum_m3,
        baustelle:baustelle_id ( id, name, nummer )
      `)
      .order("datum", { ascending: true })
      .order("time_von", { ascending: true })
      .limit(2000);

    if (error) return res.status(400).json({ error: error.message });

    // Rohdaten als JSON zurÃƒÂ¼ck (fÃƒÂ¼r Excel-Download verwendest du deinen ExportButton)
    return res.status(200).json({ rows: data ?? [] });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
