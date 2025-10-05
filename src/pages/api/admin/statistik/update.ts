export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

/**
 * Admin: Statistik-Snapshot updaten (robust).
 * - PATCH only
 * - Basic Auth
 * - Falls Tabelle nicht existiert -> freundliche Meldung (kein Hard-Error)
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;

  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).end();
  }
  res.setHeader("Cache-Control", "no-store");

  try {
    const sb = getSupabaseAdmin();

    const { id, note, payload, scope, from, to } = (req.body || {}) as {
      id?: string;
      note?: string | null;
      payload?: any;
      scope?: string | null;
      from?: string | null; // YYYY-MM-DD
      to?: string | null;   // YYYY-MM-DD
    };

    if (!id) return res.status(400).json({ error: "id fehlt" });

    const row: Record<string, any> = {};
    if (typeof note !== "undefined") row.note = note;
    if (typeof payload !== "undefined") row.payload = payload;
    if (typeof scope !== "undefined") row.scope = scope;
    if (typeof from !== "undefined") row.from = from ? String(from).slice(0, 10) : null;
    if (typeof to   !== "undefined") row.to   = to   ? String(to).slice(0, 10)   : null;

    if (Object.keys(row).length === 0) {
      return res.status(400).json({ error: "Keine Felder zum Aktualisieren ÃƒÂ¼bergeben." });
    }

    try {
      const up = await sb
        .from("statistik_snapshots")
        .update(row)
        .eq("id", id)
        .select()
        .single();

      if (up.error) {
        if ((up.error as any).code === "42P01") {
          return res.status(200).json({
            ok: true,
            message: "Tabelle 'statistik_snapshots' ist (noch) nicht angelegt Ã¢â‚¬â€œ Update ÃƒÂ¼bersprungen.",
            skipped: true,
          });
        }
        throw up.error;
      }

      return res.status(200).json({ ok: true, item: up.data });
    } catch (e: any) {
      const code = e?.code || e?.details || "";
      if (code === "42P01") {
        return res.status(200).json({
          ok: true,
          message: "Tabelle 'statistik_snapshots' ist (noch) nicht angelegt Ã¢â‚¬â€œ Update ÃƒÂ¼bersprungen.",
          skipped: true,
        });
      }
      throw e;
    }
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
