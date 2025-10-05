import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function requireBasic(req: NextApiRequest) {
  const auth = req.headers.authorization || "";
  const m = auth.match(/^Basic\s+(.+)$/i);
  if (!m) return false;
  try {
    const dec = Buffer.from(m[1], "base64").toString("ascii");
    const [u, p] = dec.split(":");
    return u === (process.env.BASIC_AUTH_USER || "") && p === (process.env.BASIC_AUTH_PASS || "");
  } catch { return false; }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireBasic(req)) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Kolonnenplan Admin"');
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { id, override } = req.body || {};
  if (!id) return res.status(400).json({ error: "id fehlt" });
  if (override != null && override !== "red") {
    return res.status(400).json({ error: "override muss null oder 'red' sein" });
  }

  const sb = getSupabaseAdmin();
  const { error } = await sb.from("baustelle").update({ ampel_override: override ?? null }).eq("id", String(id));
  if (error) return res.status(500).json({ error: error.message });

  return res.json({ ok: true, id, override: override ?? null });
}
