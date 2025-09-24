// src/pages/api/admin/baustelle/delete.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

/**
 * Soft-Delete: setzt archiviert=true (oder wieder false, wenn restore=1)
 * Body: { id: string, restore?: boolean }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }

  try {
    const id = String(req.body?.id || "").trim();
    const restore = String(req.body?.restore ?? "").trim().toLowerCase() === "1";
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();
    const q = await sb
      .from("baustelle")
      .update({ archiviert: restore ? false : true })
      .eq("id", id)
      .select("id, archiviert")
      .single();

    if (q.error) throw q.error;
    return res.status(200).json({ ok: true, item: q.data });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
