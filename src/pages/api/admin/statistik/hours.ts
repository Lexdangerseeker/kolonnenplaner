import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";

type Cand = {
  table: string; datum: string; von: string; bis: string; pause: string; crew: string; statusCol?: string;
};
const CANDIDATES: Cand[] = [
  { table: "einsatz", datum: "datum",             von: "time_von", bis: "time_bis", pause: "pause_min", crew: "crew_size", statusCol: "status" },
  { table: "einsatz", datum: "datum",             von: "von",      bis: "bis",      pause: "pause",     crew: "anzahl_mitarbeiter", statusCol: "status" },
  { table: "einsatz", datum: "durchgangsdatum",   von: "von",      bis: "bis",      pause: "pause",     crew: "anzahl_mitarbeiter", statusCol: "status" },
];

function parseTimeToMin(s?: string | null): number | null {
  if (!s) return null;
  const m = String(s).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = Math.min(23, Math.max(0, parseInt(m[1], 10)));
  const mm = Math.min(59, Math.max(0, parseInt(m[2], 10)));
  // Sekunden (m[3]) werden ignoriert
  return hh * 60 + mm;
}
function diffNetMinutes(v?: string|null, b?: string|null, pauseMin?: number|null): number {
  const a = parseTimeToMin(v), c = parseTimeToMin(b);
  if (a == null || c == null) return 0;
  let d = c - a;
  if (d < 0) d = 0; // einfache Absicherung (kein Übernacht-Fall)
  const p = Number.isFinite(pauseMin as any) ? Math.max(0, Number(pauseMin)) : 0;
  return Math.max(0, d - p);
}

async function tryFetch(sb: any, cand: Cand, from: string, to: string, ids: string[], withStatus: boolean) {
  const sel = ["baustelle_id", cand.datum, cand.von, cand.bis, cand.pause, cand.crew].join(", ");
  let q = sb.from(cand.table).select(sel);
  if (from) q = q.gte(cand.datum, from);
  if (to)   q = q.lte(cand.datum, to);
  if (ids.length) q = q.in("baustelle_id", ids);
  if (withStatus && cand.statusCol) q = q.eq(cand.statusCol, "erledigt");

  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map((r: any) => ({
    baustelle_id: String(r["baustelle_id"]),
    datum: r[cand.datum],
    von: r[cand.von],
    bis: r[cand.bis],
    pause: r[cand.pause],
    crew: r[cand.crew],
  }));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const from = String(req.query.from || "").slice(0,10);
    const to   = String(req.query.to   || "").slice(0,10);
    const idsParam = String(req.query.ids || "").trim();
    const ids = idsParam ? idsParam.split(",").map(s=>s.trim()).filter(Boolean) : [];

    const URL  = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const SR   = process.env.SUPABASE_SERVICE_ROLE;
    const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!URL || (!SR && !ANON)) {
      return res.status(200).json({ ok:false, reason:"no_creds", map:{} });
    }
    const sb = createClient(URL, SR || ANON, { auth: { persistSession:false } });

    let rows: any[] = [];
    let used: Cand | null = null;

    // 1) mit Status='erledigt' probieren
    for (const c of CANDIDATES) {
      try {
        const r = await tryFetch(sb, c, from, to, ids, true);
        used = c; rows = r; break;
      } catch { /* next candidate */ }
    }
    // 2) wenn 0 Zeilen, Status-Filter weglassen (manche Systeme setzen keinen Status)
    if ((!rows || rows.length === 0) && !used) {
      for (const c of CANDIDATES) {
        try {
          const r = await tryFetch(sb, c, from, to, ids, false);
          used = c; rows = r; break;
        } catch { /* next candidate */ }
      }
    }

    const map: Record<string, { sum_hours:number; sum_ma_hours:number; count:number }> = {};
    for (const r of (rows || [])) {
      const netMin = diffNetMinutes(r.von, r.bis, r.pause);
      const h = netMin / 60;
      const crew = Math.max(1, Number.isFinite(r.crew as any) ? Number(r.crew) : 1);
      const mh = h * crew;
      if (!map[r.baustelle_id]) map[r.baustelle_id] = { sum_hours:0, sum_ma_hours:0, count:0 };
      map[r.baustelle_id].sum_hours    += h;
      map[r.baustelle_id].sum_ma_hours += mh;
      map[r.baustelle_id].count        += 1;
    }

    return res.status(200).json({
      ok: true,
      used: used ? { table: used.table, datum: used.datum, von: used.von, bis: used.bis, pause: used.pause, crew: used.crew } : null,
      from, to,
      map
    });
  } catch (e:any) {
    return res.status(200).json({ ok:false, error: e?.message || String(e), map:{} });
  }
}