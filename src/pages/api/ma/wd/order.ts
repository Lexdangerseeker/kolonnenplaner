import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
const sb = getSupabaseAdmin();

function todayISO(){ return new Date().toISOString().slice(0,10); }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "PUT") return res.status(405).json({ error: "Method not allowed" });
    const b = req.body || {};
    const kolonne = Number(b.kolonne ?? "");
    const ids: string[] = Array.isArray(b.ids) ? b.ids : [];
    const datum = String(b.date || todayISO());
    if (!kolonne || !ids.length) return res.status(400).json({ error: "kolonne & ids required" });

    // Remove previous order
    const { error: e1 } = await sb.from("wd_order").delete().eq("datum", datum).eq("kolonne", kolonne);
    if (e1) throw e1;

    // Insert new
    const rows = ids.map((id, i) => ({ datum, kolonne, baustelle_id: id, pos: i+1 }));
    const { error: e2 } = await sb.from("wd_order").insert(rows);
    if (e2) throw e2;

    return res.status(200).json({ ok: true });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
