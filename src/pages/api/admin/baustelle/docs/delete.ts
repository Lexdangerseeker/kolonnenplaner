// src/pages/api/admin/baustelle/docs/delete.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = (process.env.BAUSTELLE_FILES_BUCKET || "baustelle-lv").trim();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const { id, path } = (req.body || {}) as { id?: string; path?: string };
    const baustelle_id = String(id || "").trim();
    const storagePath  = String(path || "").trim();

    if (!baustelle_id) return res.status(400).json({ error: "id fehlt" });
    if (!storagePath)  return res.status(400).json({ error: "path fehlt" });
    if (!storagePath.startsWith(`${baustelle_id}/`)) {
      return res.status(400).json({ error: "path passt nicht zur Baustellen-ID" });
    }

    const sb = getSupabaseAdmin();
    const del = await sb.storage.from(BUCKET).remove([storagePath]);
    if (del.error) throw del.error;

    // Optionale DB-Zeile entfernen (weich, wenn Tabelle fehlt)
    try {
      await sb.from("baustelle_datei").delete().eq("storage_path", storagePath);
    } catch { /* ignore */ }

    return res.status(200).json({ ok: true });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

