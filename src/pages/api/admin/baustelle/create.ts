// src/pages/api/admin/baustelle/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") return res.status(405).end();

  const sb = getSupabaseAdmin();
  const { name, adresse, plz, ort, projekt_nr, kunden_nr, durchgaenge } =
    req.body ?? {};

  const { data, error } = await sb
    .from("baustelle")
    .insert({
      name,
      adresse,
      plz,
      ort,
      projekt_nr,
      kunden_nr,
      durchgaenge,
      aktiv: true,
    })
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });
  return res.status(200).json({ ok: true, baustelle: data });
}
