// src/pages/api/admin/mitarbeiter/docs/list.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = "ma-dokumente";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }

  try {
    const mitarbeiter_id = String(req.query.id || "").trim();
    if (!mitarbeiter_id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();

    const q = await sb
      .from("ma_dokument")
      .select("id, name, path, size_bytes, content_type, uploaded_at, note")
      .eq("mitarbeiter_id", mitarbeiter_id)
      .order("uploaded_at", { ascending: false });

    if (q.error) throw q.error;

    const items = q.data || [];

    // Optional: gleich signierte Download-URLs (z. B. 60 Min gÃƒÆ’Ã‚Â¼ltig)
    const withUrls = await Promise.all(
      items.map(async (it: any) => {
        if (!it?.path) return { ...it, downloadUrl: null };
        try {
          const sig = await sb.storage.from(BUCKET).createSignedUrl(it.path, 60 * 60);
          return { ...it, downloadUrl: sig.data?.signedUrl || null };
        } catch {
          return { ...it, downloadUrl: null };
        }
      })
    );

    return res.status(200).json({ ok: true, items: withUrls });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

