// src/pages/api/admin/zeiten/list.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
// Optional: nur wenn vorhanden (du hast _basicAuth.ts bereits gezeigt)
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Optionaler BasicAuth-Schutz fÃƒÂ¼r Admin-APIs
  if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res)) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();

    // optionale Filter: ?from=YYYY-MM-DD&to=YYYY-MM-DD&baustelle_id=...
    const { from, to, baustelle_id } = req.query as {
      from?: string;
      to?: string;
      baustelle_id?: string;
    };

    let q = sb
      .from("einsatz")
      .select(
        `
        id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, status,
        schnittgut_sum_m3,
        baustelle:baustelle_id ( id, nummer, name )
      `,
      )
      .order("datum", { ascending: true })
      .order("time_von", { ascending: true });

    if (from) q = q.gte("datum", from);
    if (to) q = q.lte("datum", to);
    if (baustelle_id) q = q.eq("baustelle_id", baustelle_id);

    const { data, error } = await q;

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ rows: data ?? [] });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
