// src/pages/api/ma/einsaetze/[id]/m3.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "not logged in" });
  if (req.method !== "PATCH") return res.status(405).end();

  const id = String(req.query.id || "");
  const { schnittgut_sum_m3 } = req.body || {};
  if (!id) return res.status(400).json({ error: "id required" });

  const sb = getSupabaseAdmin();
  const upd = await sb.from("einsatz").update({
    schnittgut_sum_m3: (schnittgut_sum_m3 != null ? Number(schnittgut_sum_m3) : null)
  }).eq("id", id).select("id").single();

  if (upd.error) return res.status(502).json({ error: upd.error.message });
  res.status(200).json({ ok: true, id: upd.data!.id });
}
