// /src/pages/api/admin/mitarbeiter/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const sb = getSupabaseAdmin();

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const vorname = String(body?.vorname || "").trim();
    const nachname = (body?.nachname == null ? "" : String(body.nachname)).trim();
    const kolonne_id = body?.kolonne_id || null;
    const pin = String(body?.pin || "").trim();

    if (!vorname) return res.status(400).json({ error: "Vorname ist Pflicht." });
    if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: "PIN muss 4-stellig sein." });

    const name = [vorname, nachname].filter(Boolean).join(" ");

    const { data, error } = await sb
      .from("mitarbeiter")
      .insert({
        name,
        vorname,
        nachname: nachname || null,
        kolonne_id: kolonne_id || null,
        pin_plain: pin,
        active: true,
      })
      .select("id")
      .single();

    if (error) throw error;

    return res.json({ ok: true, id: data.id });
  } catch (e: any) {
    const msg = e?.message || String(e);
    return res.status(500).json({ error: msg });
  }
}
