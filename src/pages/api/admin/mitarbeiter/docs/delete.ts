// src/pages/api/admin/mitarbeiter/docs/delete.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = "ma-dokumente";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }

  try {
    const id = String(req.body?.id || "").trim();
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();

    // Datensatz holen
    const q = await sb.from("ma_dokument").select("id, path").eq("id", id).single();
    if (q.error) throw q.error;
    const path = q.data?.path as string | null;

    // Storage lÃƒÆ’Ã‚Â¶schen (falls vorhanden)
    if (path) { await sb.storage.from(BUCKET).remove([path]); }

    // DB lÃƒÆ’Ã‚Â¶schen
    const del = await sb.from("ma_dokument").delete().eq("id", id);
    if (del.error) throw del.error;

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

