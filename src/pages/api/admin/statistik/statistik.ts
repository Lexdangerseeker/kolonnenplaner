export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
// KORREKTER PFAD (4x .. hoch zu src, dann /lib)
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
// KORREKTER PFAD (eine Ebene hoch zum admin-Ordner)
import { requireAdminBasicAuth } from "../_authMini";

/**
 * Admin: Statistik-Liste (robust).
 * - GET only
 * - Basic Auth
 * - Falls Tabelle noch nicht existiert -> leere Liste (kein Build-/Runtime-Abbruch)
 *
 * Erwartete (optionale) Tabelle: statistik_snapshots
 *   Spalten: id (uuid), created_at (timestamptz), scope (text), from (date), to (date), payload (jsonb), note (text)
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }
  res.setHeader("Cache-Control", "no-store");

  try {
    const sb = getSupabaseAdmin();

    // Versuchen zu lesen Ã¢â‚¬â€œ wenn Tabelle fehlt (42P01), einfach leere Liste liefern
    let items: any[] = [];
    try {
      const q = await sb
        .from("statistik_snapshots")
        .select("id, created_at, scope, from, to, payload, note")
        .order("created_at", { ascending: false });
      if (q.error) {
        // 42P01 = undefined table
        if ((q.error as any).code !== "42P01") throw q.error;
      } else {
        items = q.data || [];
      }
    } catch (e: any) {
      // Fallback ohne die gesamte API zu killen
      const code = e?.code || e?.details || "";
      if (code && String(code) !== "42P01") {
        // echte, unerwartete Fehler weiterreichen
        throw e;
      }
      items = [];
    }

    return res.status(200).json({ ok: true, count: items.length, items });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
