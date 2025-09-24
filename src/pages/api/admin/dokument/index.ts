// src/pages/api/admin/dokument/index.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res)) return;

  if (req.method === "POST") {
    const { mitarbeiter_id, title, category = "sonstiges", storage_key, visible_to_employee = true } = req.body || {};
    if (!mitarbeiter_id || !title || !storage_key) return res.status(400).json({ error: "mitarbeiter_id, title, storage_key erforderlich" });
    const sb = getSupabaseAdmin();
    const ins = await sb.from("dokument").insert({ mitarbeiter_id, title, category, storage_key, visible_to_employee }).select().single();
    if (ins.error) return res.status(502).json({ error: ins.error.message });
    return res.status(200).json({ ok: true, item: ins.data });
  }

  res.status(405).end();
}
