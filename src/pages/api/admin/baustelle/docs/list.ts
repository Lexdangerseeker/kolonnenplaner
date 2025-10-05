// src/pages/api/admin/baustelle/docs/list.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../../_authMini";

const BUCKET = (process.env.BAUSTELLE_FILES_BUCKET || "baustelle-lv").trim();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const id = String(req.query.id || "").trim();
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();

    // Liste aller Objekte unter <id>/ im Bucket
    const li = await sb.storage.from(BUCKET).list(id, {
      limit: 1000,
      sortBy: { column: "name", order: "desc" },
    });

    if (li.error) throw li.error;

    const files = li.data || [];

    // FÃƒÆ’Ã‚Â¼r jedes Objekt eine Download-URL signieren (10 Min)
    const items = await Promise.all(
      files.map(async (f: any) => {
        const path = `${id}/${f.name}`;
        const sig = await sb.storage.from(BUCKET).createSignedUrl(path, 600);
        return {
          name: f.name,
          path,
          size_bytes: f.metadata?.size ?? f.size ?? null,
          created_at: f.created_at ?? null,
          updated_at: f.updated_at ?? null,
          downloadUrl: sig.data?.signedUrl ?? null,
        };
      })
    );

    return res.status(200).json({ ok: true, items });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}

