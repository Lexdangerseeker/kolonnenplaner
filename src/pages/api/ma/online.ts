// src/pages/api/ma/online.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verify, getCookie, randomId } from "@/lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    const sess = verify(getCookie(req, "ma_sess") || undefined);
    if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

    const sb = getSupabaseAdmin();
    const device =
      String(req.headers["x-ma-device"] ?? req.body?.device ?? "").trim() || randomId(8);
    const now = new Date().toISOString();

    // Präsenz upserten (Primary Key: mitarbeiter_id + device)
    const up = await sb
      .from("ma_presence")
      .upsert(
        { mitarbeiter_id: sess.sub, device, last_seen: now },
        { onConflict: "mitarbeiter_id,device" }
      );

    if (up.error) {
      // Wenn Tabelle noch nicht existiert, nicht hart fehlschlagen
      if ((up.error as any)?.code === "42P01") {
        return res.status(200).json({ ok: true, note: "presence table missing (ignored)" });
      }
      return res.status(500).json({ error: up.error.message });
    }

    return res.status(200).json({ ok: true, device, at: now });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
