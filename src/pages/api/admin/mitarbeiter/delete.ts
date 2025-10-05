// src/pages/api/admin/mitarbeiter/delete.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

const BUCKET = "ma-dokumente";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }

  try {
    const id = String(req.body?.id || "").trim();
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();

    // 1) verknÃƒÂ¼pfte Dokumente laden
    const dq = await sb
      .from("ma_dokument")
      .select("id, path")
      .eq("mitarbeiter_id", id);
    if (dq.error) throw dq.error;

    const paths = (dq.data || []).map((r: any) => r.path).filter(Boolean);

    // 2) Storage-Dateien (optional) lÃƒÂ¶schen
    if (paths.length) {
      await sb.storage.from(BUCKET).remove(paths);
      // Fehler hier nicht fatal fÃƒÂ¼r DB-Konsistenz
    }

    // 3) Dokument-DB-EintrÃƒÂ¤ge lÃƒÂ¶schen
    await sb.from("ma_dokument").delete().eq("mitarbeiter_id", id);

    // 4) Mitarbeiter lÃƒÂ¶schen
    const del = await sb.from("mitarbeiter").delete().eq("id", id);
    if (del.error) {
      // FK-Verletzung (z.B. vorhandene EinsÃƒÂ¤tze/Zeiten): 409 zurÃƒÂ¼ck
      const code = (del.error as any).code;
      if (code === "23503") {
        return res.status(409).json({
          error:
            "Mitarbeiter hat verknÃƒÂ¼pfte Daten (z. B. Zeiten/EinsÃƒÂ¤tze) und kann nicht gelÃƒÂ¶scht werden. Bitte zuerst verknÃƒÂ¼pfte Daten entfernen oder Mitarbeiter inaktiv setzen.",
        });
      }
      throw del.error;
    }

    return res.status(200).json({ ok: true });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
