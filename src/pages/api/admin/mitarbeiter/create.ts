import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  res.setHeader("Cache-Control","no-store");

  try {
    const b = req.body || {};
    const name = (b.name ?? '').toString().trim();
    const nachname = (b.nachname ?? '').toString().trim();
    let pin = (b.pin ?? '').toString().replace(/\D/g,'').slice(0,4);

    if (!nachname) return res.status(400).json({ error: "Nachname ist Pflicht." });
    if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: "PIN muss 4-stellig (nur Ziffern) sein." });

    const sb = getSupabaseAdmin();
    const ins = await sb.from("mitarbeiter").insert({
      name: name || null,
      nachname,
      aktiv: true,
      pin,
    }).select("id").single();

    if (ins.error) return res.status(400).json({ error: ins.error.message });
    return res.status(201).json({ ok: true, id: ins.data.id });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
