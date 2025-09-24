export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
// Pfad: von .../pages/api/admin/statistik/list.ts hoch bis /src (4x ..), dann /lib/...
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
// Pfad: aus statistik/ eine Ebene hoch in admin/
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
      const code = e?.code || e?.details || "";
      if (code && String(code) !== "42P01") throw e;
      items = [];
    }

    return res.status(200).json({ ok: true, count: items.length, items });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
