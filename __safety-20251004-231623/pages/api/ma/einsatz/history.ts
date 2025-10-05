// src/pages/api/ma/einsatz/history.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

  const baustelle_id = String(req.query.baustelle_id || "");
  const limit = Math.max(1, Math.min(100, parseInt(String(req.query.limit||"10"),10)));
  if (!baustelle_id) return res.status(400).json({ error: "baustelle_id fehlt" });

  const sb = getSupabaseAdmin();
  const q = await sb
    .from("einsatz")
    .select("id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, schnittgut_sum_m3")
    .eq("baustelle_id", baustelle_id)
    .eq("status", "erledigt")
    .order("datum", { ascending: false })
    .order("time_von", { ascending: true })
    .limit(limit);

  if (q.error) return res.status(500).json({ error: q.error.message });
  return res.status(200).json({ ok: true, items: q.data || [] });
}
