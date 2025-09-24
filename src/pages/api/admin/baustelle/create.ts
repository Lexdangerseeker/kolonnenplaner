export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const sb = getSupabaseAdmin();
    const body = req.body || {};
    const row = {
      nummer: (body.nummer ?? "").trim() || null,
      name: (body.name ?? "").trim() || null,
      adresse: (body.adresse ?? "").trim() || null,
      plz: (body.plz ?? "").trim() || null,
      ort: (body.ort ?? "").trim() || null,
      projekt_nr: (body.projekt_nr ?? "").trim() || null,
      kunden_nr: (body.kunden_nr ?? "").trim() || null,
      rhythmus_tage: Number(body.rhythmus_tage ?? 21) || 21,
      archived: false,
    };

    const ins = await sb.from("baustelle").insert(row).select().single();
    if (ins.error) throw ins.error;

    return res.status(201).json({ ok: true, item: ins.data });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
