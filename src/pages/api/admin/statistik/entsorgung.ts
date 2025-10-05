import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";

// Kandidaten für Spaltennamen (wir nehmen, was in eurer DB existiert)
const CANDIDATES = [
  { table: "einsatz", datum: "datum",           m3: "schnittgut_m3", statusCol: "status" },
  { table: "einsatz", datum: "datum",           m3: "entsorgung_m3", statusCol: "status" },
  { table: "einsatz", datum: "datum",           m3: "m3",            statusCol: "status" },
  { table: "einsatz", datum: "durchgangsdatum", m3: "m3",            statusCol: "status" },
];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const from = String(req.query.from || "").slice(0,10);
    const to   = String(req.query.to   || "").slice(0,10);
    const idsParam = String(req.query.ids || "").trim();
    const ids = idsParam ? idsParam.split(",").map(s=>s.trim()).filter(Boolean) : [];

    const URL  = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const SR   = process.env.SUPABASE_SERVICE_ROLE;
    const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!URL || (!SR && !ANON)) return res.status(200).json({ ok:false, reason:"no_creds", map:{} });

    const sb = createClient(URL, SR || ANON, { auth: { persistSession:false } });

    async function fetchSum(table: string, datumCol: string, m3Col: string, withStatus: boolean) {
      const sel = `baustelle_id, ${datumCol}, ${m3Col}`;
      let q: any = sb.from(table).select(sel);
      if (from) q = q.gte(datumCol, from);
      if (to)   q = q.lte(datumCol, to);
      if (ids.length) q = q.in("baustelle_id", ids);
      if (withStatus) q = q.eq("status", "erledigt");
      const { data, error } = await q;
      if (error) throw error;
      const map: Record<string, number> = {};
      for (const r of (data || [])) {
        const k = String(r["baustelle_id"]);
        const val = Number(r[m3Col] ?? 0);
        if (!Number.isFinite(val)) continue;
        map[k] = (map[k] || 0) + val;
      }
      return map;
    }

    let used: any = null;
    let map: Record<string, number> = {};
    // 1) mit Status='erledigt'
    for (const c of CANDIDATES) {
      try { map = await fetchSum(c.table, c.datum, c.m3, true); used = c; break; } catch {}
    }
    // 2) ohne Status (falls nix gefunden)
    if (!used) {
      for (const c of CANDIDATES) {
        try { map = await fetchSum(c.table, c.datum, c.m3, false); used = c; break; } catch {}
      }
    }

    return res.status(200).json({ ok: !!used, used, map });
  } catch (e:any) {
    return res.status(200).json({ ok:false, error: e?.message || String(e), map:{} });
  }
}