// src/pages/api/ma/baustelle/lv-list.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

const BUCKET = "baustelle-dokumente";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // MA-Session prÃ¼fen
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }

  try {
    const baustelle_id = String(req.query.id || "").trim();
    if (!baustelle_id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();
    const q = await sb
      .from("baustelle_dokument")
      .select("id, name, path, content_type, uploaded_at")
      .eq("baustelle_id", baustelle_id)
      .order("uploaded_at", { ascending: false });

    if (q.error) throw q.error;

    const items = q.data || [];
    const withUrls = await Promise.all(items.map(async (it: any) => {
      if (!it?.path) return { ...it, url: null };
      try {
        const sig = await sb.storage.from(BUCKET).createSignedUrl(it.path, 30 * 60); // 30min
        return { ...it, url: sig.data?.signedUrl || null };
      } catch {
        return { ...it, url: null };
      }
    }));

    return res.status(200).json({ ok: true, items: withUrls });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
