// src/pages/api/admin/baustelle/docs/attach.ts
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
    const { id, path, filename, size_bytes, content_type, note } = (req.body || {}) as {
      id?: string;
      path?: string;
      filename?: string;
      size_bytes?: number;
      content_type?: string;
      note?: string | null;
    };

    const baustelle_id = String(id || "").trim();
    const storagePath = String(path || "").trim();

    if (!baustelle_id) return res.status(400).json({ error: "id fehlt" });
    if (!storagePath) return res.status(400).json({ error: "path fehlt" });
    if (!storagePath.startsWith(`${baustelle_id}/`)) {
      return res.status(400).json({ error: "path passt nicht zur Baustellen-ID" });
    }

    const sb = getSupabaseAdmin();

    // PrÃƒÆ’Ã‚Â¼fen, ob das Objekt im Storage existiert (via signed URL)
    const chk = await sb.storage.from(BUCKET).createSignedUrl(storagePath, 60);
    if (chk.error || !chk.data?.signedUrl) {
      return res.status(404).json({ error: "Datei im Storage nicht gefunden" });
    }

    // Versuche optional, eine DB-Zeile zu schreiben (falls Tabelle existiert)
    // Erwartete Tabelle (optional): baustelle_datei
    try {
      const ins = await sb.from("baustelle_datei").insert({
        baustelle_id,
        storage_path: storagePath,
        file_name: filename ?? null,
        mime: content_type ?? null,
        size: size_bytes ?? null,
        note: note ?? null,
      }).select("id").single();

      if (ins.error) {
        // Tabelle existiert nicht? (42P01) -> weich zurÃƒÆ’Ã‚Â¼ckfallen
        // Andere Fehler: trotzdem weich zurÃƒÆ’Ã‚Â¼ckfallen, damit der Upload-Fluss nie blockiert
        // console.log("attach insert warning:", ins.error);
        return res.status(200).json({ ok: true, noDB: true, warning: ins.error.message });
      }
      return res.status(200).json({ ok: true, id: ins.data.id });
    } catch {
      // Falls die Tabelle fehlt oder Schema anders ist: weich zurÃƒÆ’Ã‚Â¼ckfallen
      return res.status(200).json({ ok: true, noDB: true });
    }
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

