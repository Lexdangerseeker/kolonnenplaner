import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  try {
    const body = req.body || {};
    const baustelle_id = String(body.baustelle_id || "");
    if (!baustelle_id) return res.status(400).json({ error: "baustelle_id fehlt" });

    const sb = getSupabaseAdmin();
    // Kolonne lookup
    const bs = await sb.from("winterdienst_baustellen").select("id, kolonne").eq("id", baustelle_id).single();
    if (bs.error || !bs.data) return res.status(400).json({ error: bs.error?.message || "Baustelle nicht gefunden" });

    const nowIso = new Date().toISOString();
    // Optional: erledigt_by aus Session (hier erstmal null)
    const ins = await sb.from("winterdienst_durchgang").insert({
      baustelle_id: baustelle_id,
      kolonne: bs.data.kolonne,
      end_at: nowIso,
      erledigt_by: null
    }).select().single();
    if (ins.error) return res.status(400).json({ error: ins.error.message });

    // Wegezeit grob fÃ¼r vorherigen Durchgang der gleichen Kolonne setzen (wenn gewÃ¼nscht)
    // (vereinfachte Logik â€“ kann spÃ¤ter angepasst werden)
    const prev = await sb
      .from("winterdienst_durchgang")
      .select("id, end_at")
      .eq("kolonne", bs.data.kolonne)
      .lt("end_at", nowIso)
      .order("end_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!prev.error && prev.data && prev.data.id !== ins.data.id) {
      const prevEnd = new Date(prev.data.end_at).getTime();
      const diffMin = Math.max(0, Math.round((Date.now() - prevEnd) / 60000));
      await sb.from("winterdienst_durchgang").update({ fahrzeit_min_zum_next: diffMin }).eq("id", prev.data.id);
    }

    return res.status(200).json({ ok: true, item: ins.data });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
