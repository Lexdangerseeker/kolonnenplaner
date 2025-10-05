// src/pages/api/ma/dokumente/index.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "not logged in" });
  if (req.method !== "GET") return res.status(405).end();

  const uid = String(sess.sub);
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("dokument")
    .select("id, title, category, storage_key, uploaded_at, visible_to_employee")
    .eq("mitarbeiter_id", uid)
    .eq("visible_to_employee", true)
    .order("uploaded_at", { ascending: false });

  if (error) return res.status(502).json({ error: error.message });

  // signierte Download-URLs (kurzlebig, z.B. 60 min)
  const out = [];
  for (const d of (data || [])) {
    const { data: url, error: e2 } = await sb.storage.from("personal").createSignedUrl(d.storage_key, 60 * 60);
    out.push({
      ...d,
      download_url: e2 ? null : url?.signedUrl || null
    });
  }
  res.status(200).json({ ok: true, items: out });
}
