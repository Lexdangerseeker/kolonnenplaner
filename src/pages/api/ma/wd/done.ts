import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
const sb = getSupabaseAdmin();

function todayISO(){ return new Date().toISOString().slice(0,10); }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    const b = req.body || {};
    const kolonne = Number(b.kolonne ?? "");
    const baustelle_id = String(b.baustelle_id || "");
    const datum = String(b.date || todayISO());
    const note = b.note ? String(b.note) : null;
    if (!kolonne || !baustelle_id) return res.status(400).json({ error: "kolonne & baustelle_id required" });

    // Insert erledigt (returning)
    const { data: inserted, error: e1 } = await sb
      .from("wd_erledigt")
      .insert([{ datum, kolonne, baustelle_id, note }])
      .select()
      .single();
    if (e1) throw e1;

    // Vorheriges Event heute/kolonne -> Gap aktualisieren
    const { data: prev, error: e2 } = await sb
      .from("wd_erledigt")
      .select("id, done_at")
      .eq("datum", datum)
      .eq("kolonne", kolonne)
      .lt("done_at", inserted.done_at)
      .order("done_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (e2) throw e2;

    if (prev && prev.id) {
      const t1 = new Date(String(prev.done_at)).getTime();
      const t2 = new Date(String(inserted.done_at)).getTime();
      const gapMin = Math.max(0, Math.round((t2 - t1) / 60000));
      await sb.from("wd_erledigt").update({ next_gap_min: gapMin }).eq("id", prev.id);
      await sb.from("wd_erledigt").update({ prev_id: prev.id }).eq("id", inserted.id);
    }

    return res.status(200).json({ ok: true, id: inserted.id });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
