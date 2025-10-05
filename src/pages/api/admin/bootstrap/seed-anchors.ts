// src/pages/api/admin/bootstrap/seed-anchors.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

/**
 * Einmaliger Seeder fÃƒÂ¼r Anker-DurchgÃƒÂ¤nge 2025:
 * - Rhythmus-Basis: ein erledigter Einsatz pro Baustelle (ID 4..63) mit Datum aus Mapping
 * - Crew: 3, Dauer: 6h, MA-Std: 18
 * - Setzt time_von/bis, status=erledigt
 * - Doppelte EintrÃƒÂ¤ge (gleicher Tag pro Baustelle) werden ÃƒÂ¼bersprungen
 *
 * Sicherheit: Header "x-seed-key" muss mit process.env.SEED_KEY matchen.
 */

type Mapping = Record<number, string>; // dd.mm.

const RAW: Mapping = {
  62: "01.07", 10: "15.08", 16: "25.07", 21: "03.07", 30: "14.08", 46: "14.08",
  47: "28.08", 48: "28.08", 60: "14.08", 4: "29.08", 5: "15.08", 6: "15.08",
  8: "15.08", 9: "15.08", 11: "15.08", 12: "15.08", 13: "15.08", 14: "15.08",
  15: "25.07", 31: "15.08", 32: "15.08", 33: "15.08", 41: "19.08", 52: "19.08",
  53: "19.08", 54: "19.08", 55: "19.08", 56: "20.08", 7: "31.07", 20: "31.07",
  63: "01.08", 23: "01.08", 45: "22.08", 22: "04.08", 25: "04.08", 26: "04.08",
  27: "04.08", 35: "04.08", 17: "04.08", 58: "27.08", 59: "06.08", 19: "01.09",
  34: "07.08", 36: "07.08", 61: "07.08", 28: "08.08", 29: "08.08", 37: "08.08",
  38: "08.08", 40: "29.08", 49: "29.08", 50: "08.08", 51: "08.08", 18: "01.09",
  42: "01.09", 43: "01.09", 44: "01.09", 24: "04.09",
  // ErgÃƒÂ¤nzungen laut Absprache:
  39: "15.08", 57: "15.08",
};
// Duplikat 8 war doppelt Ã¢â€ â€™ einmal reicht.
// Duplikat 35 gab es als 04.08 und 07.08 Ã¢â€ â€™ wir nehmen den FRÃƒÅ“HEREN 04.08 (oben gesetzt).

function toISO2025(ddmm: string): string {
  const m = ddmm.match(/^(\d{2})\.(\d{2})$/);
  if (!m) throw new Error(`UngÃƒÂ¼ltiges dd.mm.: ${ddmm}`);
  const [_, dd, mm] = m;
  return `2025-${mm}-${dd}`;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Nur POST erlaubt" });
    }
    const key = req.headers["x-seed-key"];
    if (!key || key !== process.env.SEED_KEY) {
      return res.status(401).json({ error: "Unauthorized (x-seed-key fehlt/ungÃƒÂ¼ltig)" });
    }

    const sb = getSupabaseAdmin();

    // 1) NummerÃ¢â€ â€™Baustelle-ID lookup laden (nur aktive Baustellen; Nummer ist deine Kennzahl)
    const { data: bs, error: bErr } = await sb
      .from("baustelle")
      .select("id, nummer, aktiv")
      .eq("aktiv", true);

    if (bErr) throw bErr;

    const byNum = new Map<number, string>(); // nummer -> baustelle.id
    for (const b of bs || []) {
      const n = Number(b.nummer);
      if (Number.isFinite(n)) byNum.set(n, b.id as string);
    }

    // 2) Iterieren & einspielen
    const results: Array<{ nummer: number; iso: string; baustelle_id?: string; action: "inserted" | "skipped" | "missing" | "error"; reason?: string }> = [];

    for (let num = 4; num <= 63; num++) {
      // Du willst 4..63 lÃƒÂ¼ckenlos
      const ddmm = RAW[num] ?? "15.08"; // Fallback: 15.08 setzen, falls nicht angegeben
      const iso = toISO2025(ddmm);

      const bId = byNum.get(num);
      if (!bId) {
        results.push({ nummer: num, iso, action: "missing", reason: "Baustelle (aktiv) mit dieser Nummer nicht gefunden" });
        continue;
      }

      // Gibt es schon einen erledigten Einsatz an diesem Tag fÃƒÂ¼r diese Baustelle? Dann skippen.
      const existing = await sb
        .from("einsatz")
        .select("id")
        .eq("baustelle_id", bId)
        .eq("datum", iso)
        .eq("status", "erledigt")
        .limit(1)
        .maybeSingle();

      if (existing.data && !existing.error) {
        results.push({ nummer: num, iso, baustelle_id: bId, action: "skipped", reason: "bereits vorhanden" });
        continue;
      }

      // Insert (Crew 3, 6h, MA-Std 18). time_von/bis gesetzt, um Checks zu erfÃƒÂ¼llen.
      const insertPayload = {
        baustelle_id: bId,
        datum: iso,
        status: "erledigt" as const,
        time_von: "07:30",
        time_bis: "13:30",
        crew_size: 3,
        dauer_hours: 6,
        mitarbeiterstunden: 18,
        // optionale Felder bleiben leer/false
        // kleine Kennzeichnung, falls du spÃƒÂ¤ter filtern willst:
        note: "[SEED-2025]",
      } as any;

      const ins = await sb.from("einsatz").insert(insertPayload).select("id").maybeSingle();
      if (ins.error) {
        results.push({ nummer: num, iso, baustelle_id: bId, action: "error", reason: ins.error.message });
      } else {
        results.push({ nummer: num, iso, baustelle_id: bId, action: "inserted" });
      }
    }

    const summary = {
      inserted: results.filter(r => r.action === "inserted").length,
      skipped: results.filter(r => r.action === "skipped").length,
      missing: results.filter(r => r.action === "missing").length,
      errors: results.filter(r => r.action === "error").length,
    };

    return res.status(200).json({ ok: true, summary, results });
  } catch (e: any) {
    console.error("seed-anchors error:", e?.message || e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
