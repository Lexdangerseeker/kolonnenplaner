import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function parseCookie(header?: string | null): Record<string,string> {
  const out: Record<string,string> = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

async function getMaId(req: NextApiRequest): Promise<string | null> {
  const cookies = parseCookie(req.headers.cookie || "");
  for (const k of ["ma_id","maId","maid","ma_uuid","ma"]) {
    if (cookies[k]) return String(cookies[k]);
  }
  try {
    const proto = (req.headers["x-forwarded-proto"] as string) || "http";
    const host  = req.headers.host!;
    const url   = `${proto}://${host}/api/ma/session`;
    const r = await fetch(url, { headers: { cookie: req.headers.cookie || "" }, cache: "no-store" });
    if (!r.ok) return null;
    const j: any = await r.json().catch(() => null);
    if (!j) return null;
    const candidates = [
      j?.ma?.id, j?.user?.id, j?.session?.ma?.id, j?.session?.user?.id,
      j?.data?.ma?.id, j?.data?.user?.id, j?.ma_id, j?.id
    ];
    for (const c of candidates) {
      if (typeof c === "string" && c) return String(c);
      if (typeof c === "number") return String(c);
    }
    return null;
  } catch { return null; }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }

  try {
    const maId = await getMaId(req);
    if (!maId) return res.status(401).json({ error: "Nicht eingeloggt" });

    const body = (req.body || {}) as any;
    const ids = new Set<string>();
    if (Array.isArray(body.ids)) for (const x of body.ids) if (x) ids.add(String(x));
    if (body.id) ids.add(String(body.id));
    const arr = Array.from(ids);
    if (!arr.length) return res.status(400).json({ error: "id oder ids[] fehlt" });

    const sb = getSupabaseAdmin();
    const q = await sb.from("ma_arbeitszeit").select("id, ma_id").in("id", arr);
    if (q.error) return res.status(400).json({ error: q.error.message });

    const own = (q.data || []).filter(r => String(r.ma_id) === String(maId)).map(r => r.id);
    if (!own.length) return res.status(403).json({ error: "Keine lÃ¶schbaren EintrÃ¤ge (Fremddaten)" });

    const del = await sb.from("ma_arbeitszeit").delete().in("id", own);
    if (del.error) return res.status(400).json({ error: del.error.message });

    return res.status(200).json({ ok: true, deleted: own.length, ids: own });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
