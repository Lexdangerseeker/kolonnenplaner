export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
// KORREKT: 4x .. bis /src/lib
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
// KORREKT: 1x .. hoch (von baustelle/ nach admin/)
import { requireAdminBasicAuth } from "../_authMini";

function isTruthy(v: unknown) {
  const s = String(v ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const sb = getSupabaseAdmin();
    const qStr = String(req.query.q || "").trim();
    const archived = isTruthy(req.query.archived) ? true : false;

    let q = sb
      .from("baustelle")
      .select("id, nummer, name, adresse, plz, ort, projekt_nr, kunden_nr, rhythmus_tage, archived")
      .eq("archived", archived)
      .order("nummer", { ascending: true });

    if (qStr) {
      try {
        q = q.or(
          [
            `nummer.ilike.%${qStr}%`,
            `name.ilike.%${qStr}%`,
            `ort.ilike.%${qStr}%`,
            `plz.ilike.%${qStr}%`,
            `projekt_nr.ilike.%${qStr}%`,
            `kunden_nr.ilike.%${qStr}%`,
          ].join(",")
        );
      } catch { /* ignore */ }
    }

    const { data, error } = await q;
    if (error) throw error;

    return res.status(200).json({ ok: true, items: data || [] });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
