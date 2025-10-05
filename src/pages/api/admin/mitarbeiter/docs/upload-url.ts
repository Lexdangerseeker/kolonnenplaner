// src/pages/api/admin/mitarbeiter/docs/upload-url.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = "ma-dokumente";

/**
 * Gibt eine signierte Upload-URL fÃƒÆ’Ã‚Â¼r den Storage zurÃƒÆ’Ã‚Â¼ck
 * und legt gleichzeitig einen DB-Eintrag in ma_dokument an.
 * Body: { id: string (mitarbeiter_id), file_name: string, mime?: string, note?: string }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const mitarbeiter_id = String(req.body?.id || "").trim();
    const file_name = String(req.body?.file_name || "").trim();
    const mime = String(req.body?.mime || "application/pdf").trim();
    const note = (req.body?.note ?? null) as string | null;

    if (!mitarbeiter_id || !file_name) {
      return res.status(400).json({ error: "id und file_name erforderlich" });
    }

    const sb = getSupabaseAdmin();

    // Sicheren Pfad bauen: ma/<id>/<timestamp>_<file_name>
    const stamp = Date.now();
    const safe = file_name.replace(/[^A-Za-z0-9._-]/g, "_");
    const path = `ma/${mitarbeiter_id}/${stamp}_${safe}`;

    // signierte Upload-URL (Client lÃƒÆ’Ã‚Â¤dt direkt in Storage)
    const sig = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
    if (sig.error || !sig.data?.url) {
      return res.status(500).json({ error: sig.error?.message || "Upload-URL fehlgeschlagen" });
    }

    // DB-Eintrag vormerken
    const ins = await sb
      .from("ma_dokument")
      .insert({
        mitarbeiter_id,
        name: file_name,
        path,
        size_bytes: null,
        content_type: mime,
        note,
        uploaded_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (ins.error) return res.status(500).json({ error: ins.error.message });

    return res.status(200).json({
      ok: true,
      doc_id: ins.data.id,
      uploadUrl: sig.data.url,
      path,
    });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

