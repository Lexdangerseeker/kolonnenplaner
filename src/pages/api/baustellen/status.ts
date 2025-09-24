// src/pages/api/baustellen/status.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { isoToday, lastDoneFrom, nextDue, overdueDays } from "@/lib/schedule";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const sb = getSupabaseAdmin();

    const bq: any = await sb
      .from("baustelle")
      .select("id, nummer, name, adresse, plz, ort, aktiv, rhythmus_tage")
      .eq("aktiv", true);

    if (bq.error) throw bq.error;
    const bs: any[] = bq.data || [];
    const ids = bs.map(b => b.id);
    if (!ids.length) return res.status(200).json({ ok: true, items: [] });

    const eqAll: any = await sb
      .from("einsatz")
      .select("baustelle_id, datum, status")
      .eq("status", "erledigt")
      .in("baustelle_id", ids);

    if (eqAll.error) throw eqAll.error;
    const erledigtAlle: any[] = eqAll.data || [];

    const today = isoToday();
    const items = bs.map(b => {
      const k = String(b.id);
      const letzter = lastDoneFrom(erledigtAlle, k);
      const rhythmus = Number.isFinite(b.rhythmus_tage) ? Number(b.rhythmus_tage) : 21;
      const naechster = nextDue(letzter, rhythmus);
      const ueberf = overdueDays(today, naechster);
      return {
        baustelle_id: k,
        nummer: b.nummer ?? null,
        name: b.name ?? null,
        adresse: b.adresse ?? null,
        plz: b.plz ?? null,
        ort: b.ort ?? null,
        letzter_durchgang: letzter,
        rhythmus_tage: rhythmus,
        naechster_faellig_am: naechster,
        ueberfaellig_tage: ueberf,
      };
    });

    // Gleiche Sortierlogik überall
    items.sort((a, b) =>
      (b.ueberfaellig_tage || 0) - (a.ueberfaellig_tage || 0) ||
      String(a.naechster_faellig_am || "9999-12-31").localeCompare(String(b.naechster_faellig_am || "9999-12-31"))
    );

    return res.status(200).json({ ok: true, count: items.length, items });
  } catch (e: any) {
    console.error("baustellen/status error:", e?.message || e);
    res.status(500).json({ error: e?.message || String(e) });
  }
}
