import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verifyJWT } from "../../../../lib/maJwt";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  try {
    const token = req.cookies["ma_session"];
    const sess = token ? verifyJWT<{ ma_id: string }>(token) : null;
    if (!sess?.ma_id) return res.status(401).json({ error: "Nicht eingeloggt" });

    const { datum, time_von, time_bis, pause_min = 0, art = "arbeit", fahrer = false, note = "" } =
      (req.body ?? {}) as Record<string, any>;

    if (!datum) return res.status(400).json({ error: "datum erforderlich" });
    if (art === "arbeit") {
      if (!time_von || !time_bis) return res.status(400).json({ error: "Zeit von/bis erforderlich" });
    }

    const sb = getSupabaseAdmin();
    const ins = await sb.from("ma_arbeitszeit").insert({
      ma_id: sess.ma_id,
      datum,
      time_von: art === "arbeit" ? time_von : null,
      time_bis: art === "arbeit" ? time_bis : null,
      pause_min: Number(pause_min || 0),
      art,
      fahrer: !!fahrer,
      note: note || null,
    }).select("*").single();

    if (ins.error) return res.status(400).json({ error: ins.error.message });

    // aktualisierte Liste für den Tag zurückgeben
    const list = await sb.from("ma_arbeitszeit")
      .select("*")
      .eq("ma_id", sess.ma_id)
      .gte("datum", datum)
      .lte("datum", datum)
      .order("created_at", { ascending: false });

    res.status(200).json({ ok: true, row: ins.data, dayItems: list.data || [] });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
