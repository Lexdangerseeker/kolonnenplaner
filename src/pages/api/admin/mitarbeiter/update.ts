import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function okAuth(req: NextApiRequest, res: NextApiResponse) {
  const isDev = process.env.NODE_ENV !== "production";
  const disabled = isDev && String(process.env.ADMIN_AUTH_DISABLED || "").trim() === "1";
  if (disabled) return true;

  const user = (process.env.BASIC_AUTH_USER || "").trim();
  const pass = (process.env.BASIC_AUTH_PASS || "").trim();
  if (!user || !pass) return true;

  const h = req.headers.authorization || "";
  if (!h.startsWith("Basic ")) {
    res.setHeader("WWW-Authenticate", 'Basic realm="admin"');
    res.status(401).end("Unauthorized");
    return false;
  }
  const [u, p] = Buffer.from(h.slice(6), "base64").toString("utf8").split(":");
  if (u !== user || p !== pass) {
    res.status(401).end("Unauthorized");
    return false;
  }
  return true;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!okAuth(req, res)) return;
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).end();
  }
  try {
    const { id, ...payload } = req.body || {};
    const mid = String(id || "").trim();
    if (!mid) return res.status(400).json({ error: "id fehlt" });

    // Whitelist (zunächst nur bestehende Spalten sicher updaten)
    const allowed: Record<string, any> = {};
    if (typeof payload.name === "string") allowed.name = payload.name;
    if (typeof payload.nachname === "string") allowed.nachname = payload.nachname;
    if (typeof payload.pin === "string") allowed.pin = payload.pin;
    if (typeof payload.aktiv === "boolean") allowed.aktiv = payload.aktiv;

    // --- Wenn du weitere Spalten in Postgres angelegt hast, hier freischalten ---
    // z.B.:
    // const maybe = (k: string) => { if (payload[k] !== undefined) allowed[k] = payload[k]; };
    // ["mitarbeiternr","steuer_id","email","tel","mobil","strasse","hausnummer","plz","ort",
    //  "notiz","geburtsdatum","fuehrerschein_klassen","iban","bic","notfall_name",
    //  "notfall_tel","notfall_beziehung"].forEach(maybe);

    const sb = getSupabaseAdmin();
    const up = await sb.from("mitarbeiter").update(allowed).eq("id", mid).select().single();
    if (up.error) return res.status(400).json({ error: up.error.message });
    return res.status(200).json({ ok: true, item: up.data });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
