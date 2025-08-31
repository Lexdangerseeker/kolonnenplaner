// src/pages/api/admin/mitarbeiter/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    const sb = getSupabaseAdmin();
    const { vorname, nachname, name, kolonne_id, pin } = (req.body ?? {}) as {
      vorname?: string; nachname?: string; name?: string; kolonne_id?: string | null; pin?: string;
    };

    if (!vorname || !/^\d{4}$/.test(pin || "")) {
      return res.status(400).json({ error: "Vorname und 4-stelliger PIN sind Pflicht." });
    }

    const fullName = (name && name.trim()) || [vorname, nachname].filter(Boolean).join(" ").trim();

    const { data, error } = await sb.from("mitarbeiter").insert({
      vorname: vorname.trim(),
      nachname: (nachname || "").trim() || null,
      name: fullName,
      kolonne_id: kolonne_id || null,
      pin_plain: pin,
      active: true,
    }).select("id").single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ ok: true, id: data?.id });
  } catch (e:any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
