export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
// 4x .. bis /src/lib
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
// 1x .. hoch
import { requireAdminBasicAuth } from "../_authMini";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "PATCH") { res.setHeader("Allow","PATCH"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const sb = getSupabaseAdmin();
    const { id, ...rest } = req.body || {};
    const bid = String(id || "").trim();
    if (!bid) return res.status(400).json({ error: "id fehlt" });

    const patch:any = {};
    const set = (k:string, v:any) => { if (v !== undefined) patch[k] = v; };

    set("nummer", typeof rest.nummer === "string" ? rest.nummer.trim() : undefined);
    set("name", typeof rest.name === "string" ? rest.name.trim() : undefined);
    set("adresse", typeof rest.adresse === "string" ? rest.adresse.trim() : undefined);
    set("plz", typeof rest.plz === "string" ? rest.plz.trim() : undefined);
    set("ort", typeof rest.ort === "string" ? rest.ort.trim() : undefined);
    set("projekt_nr", typeof rest.projekt_nr === "string" ? rest.projekt_nr.trim() : undefined);
    set("kunden_nr", typeof rest.kunden_nr === "string" ? rest.kunden_nr.trim() : undefined);
    if (rest.rhythmus_tage !== undefined) {
      const n = Number(rest.rhythmus_tage);
      if (Number.isFinite(n) && n > 0) patch.rhythmus_tage = n;
    }
    if (rest.archived !== undefined) patch.archived = !!rest.archived;

    const up = await sb.from("baustelle").update(patch).eq("id", bid).select().single();
    if (up.error) throw up.error;

    return res.status(200).json({ ok: true, item: up.data });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
