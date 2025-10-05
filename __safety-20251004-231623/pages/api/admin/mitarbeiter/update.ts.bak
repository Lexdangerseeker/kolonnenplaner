import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "PATCH") { res.setHeader("Allow", "PATCH"); return res.status(405).end(); }
  res.setHeader("Cache-Control", "no-store");

  try {
    const body = (req.body || {}) as any;
    const ma_id = String(body.id || "").trim();
    if (!ma_id) return res.status(400).json({ error: "id fehlt" });

    const rest: Record<string, any> = { ...body };
    delete rest.id;

    const patch: Record<string, any> = {};

    // --- PIN nur setzen, wenn wirklich 4 Ziffern; Maskierung/leer wird ignoriert ---
    if (Object.prototype.hasOwnProperty.call(rest, "pin")) {
      const raw = String(rest.pin ?? "").trim();
      if (raw === "" || raw === "â€¢â€¢â€¢â€¢" || raw === "****") {
        // ignorieren: keine PIN-Ã„nderung
      } else {
        const onlyDigits = raw.replace(/\D/g, "").slice(0, 4);
        if (!/^\d{4}$/.test(onlyDigits)) {
          return res.status(400).json({ error: "PIN muss 4-stellig (nur Ziffern) sein." });
        }
        patch.pin = onlyDigits;
      }
    }

    // --- weitere Felder (Whitelist) ---
    const allowed = ["aktiv","name","nachname","email","tel","mobil","notiz","mitarbeiternr"];
    for (const k of allowed) {
      if (Object.prototype.hasOwnProperty.call(rest, k) && rest[k] !== undefined) {
        patch[k] = rest[k];
      }
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: "nichts zu Ã¤ndern" });
    }

    const sb = getSupabaseAdmin();
    const upd = await sb.from("mitarbeiter").update(patch).eq("id", ma_id).select("id").single();
    if (upd.error) return res.status(400).json({ error: upd.error.message });

    return res.status(200).json({ ok: true, id: ma_id });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}