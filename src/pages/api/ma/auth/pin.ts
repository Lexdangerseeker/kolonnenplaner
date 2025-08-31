import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { signJWT } from "../../../../lib/maJwt";
import { serialize } from "cookie";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  try {
    const { name, pin } = req.body ?? {};
    if (!name || !/^\d{4}$/.test(pin || "")) {
      return res.status(400).json({ error: "Name & 4-stelliger PIN erforderlich" });
    }
    const sb = getSupabaseAdmin();
    // Sichere Variante ideal: RPC ma_login(name,pin). Hier direkter Lookup:
    const sel = await sb
      .from("mitarbeiter")
      .select("id,name,vorname,nachname,active,pin_plain")
      .or(`name.ilike.${name},vorname.ilike.${name},nachname.ilike.${name}`)
      .limit(1)
      .maybeSingle();

    if (sel.error || !sel.data) return res.status(401).json({ error: "Nicht gefunden" });
    if (sel.data.active === false) return res.status(403).json({ error: "Mitarbeiter inaktiv" });
    if ((sel.data.pin_plain || "") !== pin) return res.status(401).json({ error: "PIN falsch" });

    const token = signJWT({ ma_id: sel.data.id, name: sel.data.name, vorname: sel.data.vorname, nachname: sel.data.nachname });

    // HttpOnly-Cookie setzen (nur für /api/ma/* gültig)
    const cookie = serialize("ma_session", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/ma",
      maxAge: 60 * 60 * 12,
    });
    res.setHeader("Set-Cookie", cookie);
    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
