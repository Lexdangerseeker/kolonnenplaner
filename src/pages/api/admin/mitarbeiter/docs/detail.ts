// src/pages/api/admin/mitarbeiter/docs/detail.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = "ma-dokumente";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).end(); }

  try {
    const id = String(req.query.id || "").trim();
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();

    const q = await sb
      .from("ma_dokument")
      .select("id, mitarbeiter_id, name, path, size_bytes, content_type, uploaded_at, note")
      .eq("id", id)
      .single();

    if (q.error) throw q.error;

    // Signierte Download-URL
    let downloadUrl: string | null = null;
    if (q.data?.path) {
      const sig = await sb.storage.from(BUCKET).createSignedUrl(q.data.path, 600);
      downloadUrl = sig.data?.signedUrl ?? null;
    }

    return res.status(200).json({ ok: true, item: q.data, downloadUrl });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

