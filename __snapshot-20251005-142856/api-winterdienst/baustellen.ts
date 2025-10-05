import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin"; // src/pages/api/admin/winterdienst/.. -> up to src

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const sb = getSupabaseAdmin();
    if (req.method === "GET") {
      const kol = Number(req.query.kolonne || 0);
      let q = sb.from("winterdienst_baustellen").select("*").order("kolonne", { ascending: true }).order("reihenfolge", { ascending: true });
      if (kol) q = q.eq("kolonne", kol);
      const r = await q.eq("aktiv", true);
      if (r.error) return res.status(400).json({ error: r.error.message });
      return res.status(200).json({ items: r.data || [] });
    }

    if (req.method === "POST" || req.method === "PATCH") {
      const body = req.body || {};
      const up = {
        projektnr: body.projektnr ?? null,
        name: body.name ?? null,
        adresse: body.adresse ?? null,
        plz: body.plz ?? null,
        ort: body.ort ?? null,
        kolonne: body.kolonne ?? null,
        reihenfolge: body.reihenfolge ?? null,
        aktiv: body.aktiv ?? true,
        hinweis: body.hinweis ?? null,
      };

      if (req.method === "POST") {
        const ins = await sb.from("winterdienst_baustellen").insert(up).select().single();
        if (ins.error) return res.status(400).json({ error: ins.error.message });
        return res.status(200).json({ item: ins.data });
      } else {
        if (!body.id) return res.status(400).json({ error: "id fehlt" });
        const upd = await sb.from("winterdienst_baustellen").update(up).eq("id", body.id).select().single();
        if (upd.error) return res.status(400).json({ error: upd.error.message });
        return res.status(200).json({ item: upd.data });
      }
    }

    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).end();
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}