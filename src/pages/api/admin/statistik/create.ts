export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

/**
 * Admin: Statistik anlegen (Stub/ready-to-use).
 * - Auth: Basic Auth (Admin)
 * - Methode: POST
 * - Vercel-tauglich, keine DB-AbhÃƒÂ¤ngigkeit erzwingt den Build
 *
 * SpÃƒÂ¤ter: In den markierten Bereich kannst du echte Schreib-/Berechnungslogik einbauen.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  // Admin-Seite: immer frische Daten
  res.setHeader("Cache-Control", "no-store");

  try {
    // Stellt sicher, dass die Supabase-Env korrekt ist (wir mÃƒÂ¼ssen hier noch nichts schreiben).
    // Wenn du spÃƒÂ¤ter DB-Schreiblogik brauchst, kannst du 'sb' direkt verwenden.
    const sb = getSupabaseAdmin();

    // Eingaben optional entgegennehmen (fÃƒÂ¼r zukÃƒÂ¼nftige Logik)
    const body = req.body || {};
    const from = String(body.from || "").slice(0, 10) || null;
    const to   = String(body.to || "").slice(0, 10) || null;
    const scope = String(body.scope || "month"); // z.B. "month" | "range" | "all"

    // ===== HIER KANN SPÃƒâ€žTER DEINE ECHTE ERZEUGUNGS-/SPEICHERLOGIK HIN =====
    // Beispiel (auskommentiert):
    // const ins = await sb.from("statistik_snapshots").insert({
    //   created_at: new Date().toISOString(),
    //   scope,
    //   from,
    //   to,
    //   payload: {}, // hier deine berechneten Zahlen rein
    // }).select().single();
    // if (ins.error) throw ins.error;
    // return res.status(201).json({ ok: true, snapshot: ins.data });

    // Aktuell: Erfolgreiche No-Op-Antwort (lauffÃƒÂ¤hig & build-sicher)
    return res.status(201).json({
      ok: true,
      message: "Statistik-Create-Endpoint bereit. Logik kann spÃƒÂ¤ter ergÃƒÂ¤nzt werden.",
      received: { scope, from, to },
    });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
