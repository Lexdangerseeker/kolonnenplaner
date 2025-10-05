export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = (process.env.BAUSTELLE_FILES_BUCKET || "baustelle-lv").trim();

/** super simple slug */
function slugify(s: string) {
  return String(s)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;

  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const { id, filename, contentType } = (req.body || {}) as {
      id?: string; filename?: string; contentType?: string;
    };

    const baustelle_id = String(id || "").trim();
    if (!baustelle_id) return res.status(400).json({ error: "id fehlt" });

    const ct = String(contentType || "application/pdf").toLowerCase();
    const fnRaw = String(filename || "lv.pdf");
    const looksPdf = /\.pdf$/i.test(fnRaw) || ct.includes("pdf");
    if (!looksPdf) return res.status(400).json({ error: "Nur PDF erlaubt" });

    const base = slugify(fnRaw.replace(/\.pdf$/i, "")) || "lv";
    const finalName = `${Date.now()}-${base}.pdf`;
    const path = `${baustelle_id}/${finalName}`;

    const sb = getSupabaseAdmin();

    // Bucket sicherstellen
    try {
      // @ts-ignore optional je lib-version
      const chk = await (sb.storage as any).getBucket?.(BUCKET);
      if (chk?.error) {
        await sb.storage.createBucket(BUCKET, { public: false });
      }
    } catch {
      try { await sb.storage.createBucket(BUCKET, { public: false }); } catch {/* already exists */}
    }

    // Signed Upload URL
    const up = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
    if (up.error || !up.data?.signedUrl || !up.data?.token) {
      return res.status(500).json({ error: up.error?.message || "Signed-Upload-URL fehlgeschlagen" });
    }

    return res.status(200).json({
      ok: true,
      bucket: BUCKET,
      path,
      uploadUrl: up.data.signedUrl,
      token: up.data.token,
      expectHeaders: { "Content-Type": "application/pdf" },
    });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

