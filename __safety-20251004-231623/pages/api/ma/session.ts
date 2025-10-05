// src/pages/api/ma/session.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { verify, getCookie, setCookie, sign, secondsUntilEndOfDayBerlin } from "../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const disabled =
    String(process.env.MA_AUTH_DISABLED || "").toLowerCase() === "1" ||
    String(process.env.MA_AUTH_DISABLED || "").toLowerCase() === "true";

  // BYPASS-MODUS: Immer "eingeloggt"
  if (disabled) {
    try {
      const sb = getSupabaseAdmin();
      // Versuche echten Mitarbeiter zu nehmen (damit IDs konsistent sind)
      const mq = await sb
        .from("mitarbeiter")
        .select("id, nachname")
        .order("nachname", { ascending: true })
        .limit(1)
        .single();

      const user = mq.data
        ? { id: String(mq.data.id), nachname: String(mq.data.nachname) }
        : { id: "demo", nachname: "Demo" };

      // Session-Cookie setzen (bis Tagesende), damit andere Routen zufrieden sind
      const ttl = secondsUntilEndOfDayBerlin();
      const token = sign({ sub: user.id, nachname: user.nachname }, ttl);
      setCookie(res, "ma_sess", token, ttl);

      return res.status(200).json({ ok: true, user });
    } catch (e: any) {
      // Fallback: trotzdem Demo
      const user = { id: "demo", nachname: "Demo" };
      const ttl = secondsUntilEndOfDayBerlin();
      const token = sign({ sub: user.id, nachname: user.nachname }, ttl);
      setCookie(res, "ma_sess", token, ttl);
      return res.status(200).json({ ok: true, user, warning: e?.message || String(e) });
    }
  }

  // NORMALER MODUS: Token prüfen
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) {
    return res.status(401).json({ error: "Nicht eingeloggt" });
  }
  return res.status(200).json({ ok: true, user: { id: sess.sub, nachname: sess.nachname } });
}
