// src/pages/api/ma/login.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { setSession, secondsUntilEndOfDayBerlin } from "@/lib/maAuth";

function foldUmlauts(s: string) {
  return s
    .normalize("NFKD")
    .replace(/ä/gi, (m) => (m === "Ä" ? "Ae" : "ae"))
    .replace(/ö/gi, (m) => (m === "Ö" ? "Oe" : "oe"))
    .replace(/ü/gi, (m) => (m === "Ü" ? "Ue" : "ue"))
    .replace(/ß/g, "ss");
}
function sameName(a: string, b: string) {
  const A = a.trim().toLowerCase();
  const B = b.trim().toLowerCase();
  return A === B || foldUmlauts(A) === foldUmlauts(B);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    const { nachname, pin } = req.body || {};
    const nn = String(nachname || "").trim();
    const pinStr = String(pin || "").trim();

    if (!nn) return res.status(400).json({ error: "Nachname fehlt." });
    if (!/^\d{4}$/.test(pinStr)) return res.status(400).json({ error: "PIN muss 4-stellig sein." });

    const sb = getSupabaseAdmin();

    // Kandidaten suchen (case-insensitive, enthält)
    const pat = `%${nn.replace(/[%_]/g, "\\$&")}%`;
    const q = await sb
      .from("mitarbeiter")
      .select("*")
      .or(`nachname.ilike.${pat},name.ilike.${pat}`)
      .limit(20);

    if (q.error) return res.status(500).json({ error: q.error.message });

    const rows = (q.data || []).filter((r: any) =>
      r?.nachname && sameName(String(r.nachname), nn)
    );

    if (!rows.length) return res.status(401).json({ error: "Unbekannter Nachname." });

    // PIN-Feld erkennen (pin | pin4 | pin_code | …)
    const lookups = ["pin", "pin4", "pin_code", "pin_code4"];
    const match = rows.find((r: any) => {
      const raw = lookups.find((k) => Object.prototype.hasOwnProperty.call(r, k));
      if (!raw) return false;
      const val = r[raw];
      if (val == null) return false;
      const dbPin = String(val).replace(/\D/g, "").slice(0, 4);
      return dbPin === pinStr;
    });

    if (!match) return res.status(401).json({ error: "PIN falsch." });

    const device = String(req.headers["x-ma-device"] || "").slice(0, 40) || undefined;
    const ttl = secondsUntilEndOfDayBerlin(); // Tageslogin
    setSession(res, { sub: String(match.id), nachname: String(match.nachname), device }, ttl);

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    console.error("login api error:", e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
