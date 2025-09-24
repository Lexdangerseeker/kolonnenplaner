// src/pages/api/admin/mitarbeiter/detail.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

function isTruthy(v: unknown) {
  const s = String(v ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }
  res.setHeader("Cache-Control", "no-store");

  try {
    const id = String(req.query.id || "").trim();
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const includePin = isTruthy(req.query.includePin);
    const withFiles  = isTruthy(req.query.withFiles);

    const sb = getSupabaseAdmin();

    const baseCols = `
      id, name, nachname, aktiv,
      mitarbeiternr, steuer_id, email, tel, mobil,
      strasse, hausnummer, plz, ort, notiz,
      geburtsdatum, fuehrerschein_klassen, iban, bic,
      notfall_name, notfall_tel, notfall_beziehung
    `;
    const selectCols = includePin ? `${baseCols}, pin` : baseCols;

    const q = await sb.from("mitarbeiter").select(selectCols).eq("id", id).single();
    if (q.error) {
      if ((q as any).status === 406 || (q as any).code === "PGRST116") {
        return res.status(404).json({ error: "Mitarbeiter nicht gefunden" });
      }
      throw q.error;
    }
    const item = q.data;

    let files: Array<{
      id: string;
      created_at: string;
      file_name: string | null;
      mime: string | null;
      size: number | null;
      storage_path: string | null;
      note?: string | null;
      url?: string;
    }> = [];

    if (withFiles) {
      try {
        const fq = await sb
          .from("ma_datei")
          .select("id, created_at, file_name, mime, size, storage_path, note")
          .eq("mitarbeiter_id", id)
          .order("created_at", { ascending: false });

        if (!fq.error) {
          files = (fq.data || []) as any[];
          const bucket = (process.env.MA_FILES_BUCKET || "mitarbeiter").trim();
          if (bucket && files.length) {
            const newFiles: typeof files = [];
            for (const f of files) {
              if (f.storage_path) {
                try {
                  const s = await sb.storage.from(bucket).createSignedUrl(f.storage_path, 600);
                  if (!s.error && s.data?.signedUrl) {
                    newFiles.push({ ...f, url: s.data.signedUrl });
                    continue;
                  }
                } catch {}
              }
              newFiles.push(f);
            }
            files = newFiles;
          }
        }
      } catch {
        files = [];
      }
    }

    return res.status(200).json({ ok: true, item, files });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
