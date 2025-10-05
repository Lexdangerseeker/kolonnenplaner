import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
const sb = getSupabaseAdmin();

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0,10);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const kolonne = Number(req.query.kolonne ?? "");
    if (!kolonne) return res.status(400).json({ error: "kolonne required" });
    const datum = String(req.query.date || todayISO());

    // 1) Basis: aktive Baustellen dieser Kolonne
    const { data: base, error: e1 } = await sb
      .from("baustelle_winterdienst")
      .select("id, projektnr, kunden_nr, name, adresse, plz, ort, kolonne, reihenfolge, hinweis, wurfzettel_hinweis, created_at, aktiv")
      .eq("kolonne", kolonne)
      .eq("aktiv", true);
    if (e1) throw e1;

    // 2) Tages-Order (optional)
    const { data: od, error: e2 } = await sb
      .from("wd_order")
      .select("baustelle_id, pos")
      .eq("datum", datum)
      .eq("kolonne", kolonne);
    if (e2) throw e2;
    const posMap = new Map<string, number>((od||[]).map(r => [String(r.baustelle_id), Number((r as any).pos)]));

    // 3) Erledigt heute
    const { data: done, error: e3 } = await sb
      .from("wd_erledigt")
      .select("baustelle_id")
      .eq("datum", datum)
      .eq("kolonne", kolonne);
    if (e3) throw e3;
    const doneSet = new Set<string>((done||[]).map(r => String((r as any).baustelle_id)));

    // 4) Sortierung: wd_order.pos -> fallback reihenfolge -> created_at
    const items = (base||[]).map(b => ({
      ...b,
      pos: posMap.get(String(b.id)) ?? Number.isFinite(b.reihenfolge as any) ? Number(b.reihenfolge) : 999999,
      done: doneSet.has(String(b.id)),
    })).sort((a:any,b:any) => (a.pos??0)-(b.pos??0) || String(a.created_at).localeCompare(String(b.created_at)));

    return res.status(200).json({ items, datum, kolonne });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
