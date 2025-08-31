// src/pages/api/admin/mitarbeiter/update.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!assertBasicAuth(req, res)) return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const { id, ...patch } = (req.body ?? {}) as Record<string, any>;
    if (!id) return res.status(400).json({ error: "id fehlt" });
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("mitarbeiter").update(patch).eq("id", id);
    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
