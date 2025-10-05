export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireAdminBasicAuth } from "../_authMini";

function isISO(d?: string) {
  return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
}
function addDaysISO(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(aISO: string, bISO: string) {
  const a = new Date(aISO + "T00:00:00Z").getTime();
  const b = new Date(bISO + "T00:00:00Z").getTime();
  return Math.round((b - a) / (24 * 3600 * 1000));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!requireAdminBasicAuth(req, res)) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }
  // bewusst keine Caches
  res.setHeader("Cache-Control", "no-store");

  try {
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();
    const today = new Date();
    const todayISO = new Date(today.setHours(0, 0, 0, 0)).toISOString().slice(0, 10);

    const fromOk = isISO(from) ? from : addDaysISO(todayISO, -180);
    const toOk = isISO(to) ? to : todayISO;

    const sb = getSupabaseAdmin();

    // 1) Alle aktiven Baustellen
    const bq = await sb
      .from("baustelle")
      .select(
        "id, nummer, name, adresse, plz, ort, projekt_nr, kunden_nr, rhythmus_tage, erster_durchgang, archived"
      )
      .eq("archived", false);

    if (bq.error) throw bq.error;
    const baustellen = (bq.data || []) as any[];

    if (!baustellen.length) {
      return res.status(200).json({ ok: true, items: [] });
    }

    const ids = baustellen.map((b) => b.id);

    // 2) Alle erledigten EinsÃƒÂ¤tze im Zeitraum fÃƒÂ¼r diese Baustellen
    const eq = await sb
      .from("einsatz")
      .select(
        "id, baustelle_id, datum, status, schnittgut_sum_m3, schnittgut_m3, work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell"
      )
      .eq("status", "erledigt")
      .in("baustelle_id", ids)
      .gte("datum", fromOk)
      .lte("datum", toOk);

    if (eq.error) throw eq.error;
    const einsaetze = (eq.data || []) as any[];

    // 3) Aggregieren pro Baustelle
    type Agg = {
      arbeitstage: Set<string>;
      durchgaenge_gesamt: number;
      sum_schnitt_m3_total: number;
      work: { rs: number; hs: number; ss: number; bp: number; grau: number; l: number; wk: number; m: number };
      last_done: string | null;
    };
    const map = new Map<string, Agg>();

    for (const e of einsaetze) {
      const k = String(e.baustelle_id);
      const a =
        map.get(k) ||
        ({
          arbeitstage: new Set<string>(),
          durchgaenge_gesamt: 0,
          sum_schnitt_m3_total: 0,
          work: { rs: 0, hs: 0, ss: 0, bp: 0, grau: 0, l: 0, wk: 0, m: 0 },
          last_done: null,
        } as Agg);

      const d: string | null = e.datum ? String(e.datum) : null;
      if (d) {
        a.arbeitstage.add(d);
        a.durchgaenge_gesamt += 1;
        if (!a.last_done || d > a.last_done) a.last_done = d;
      }

      // Schnittgut summieren (robust: zwei mÃƒÂ¶gliche Spaltennamen)
      const m3 = Number.isFinite(Number(e.schnittgut_sum_m3))
        ? Number(e.schnittgut_sum_m3)
        : Number(e.schnittgut_m3) || 0;
      a.sum_schnitt_m3_total += m3;

      // Work-Flags zÃƒÂ¤hlen
      if (e.work_rs) a.work.rs++;
      if (e.work_hs) a.work.hs++;
      if (e.work_ss) a.work.ss++;
      if (e.work_bp) a.work.bp++;
      if (e.work_grau) a.work.grau++;
      if (e.work_l) a.work.l++;
      if (e.work_wk) a.work.wk++;
      if (e.work_muell) a.work.m++;

      map.set(k, a);
    }

    const items = baustellen.map((b) => {
      const k = String(b.id);
      const agg = map.get(k);
      const arbeits = agg ? Array.from(agg.arbeitstage).sort() : [];
      const last = agg?.last_done || (b.erster_durchgang ? String(b.erster_durchgang) : null);
      const rhythmus = Number(b.rhythmus_tage || 21) || 21;
      const nextDue = last ? addDaysISO(last, rhythmus) : null;
      const overdue = nextDue ? Math.max(0, daysBetween(todayISO, nextDue) * -1) : 0;

      return {
        baustelle_id: k,
        nummer: b.nummer ?? null,
        name: b.name ?? null,
        adresse: b.adresse ?? null,
        plz: b.plz ?? null,
        ort: b.ort ?? null,
        projekt_nr: b.projekt_nr ?? null,
        kunden_nr: b.kunden_nr ?? null,

        erster_durchgang: b.erster_durchgang ?? null,
        rhythmus_tage: rhythmus,
        naechster_faellig_am: nextDue,
        ueberfaellig_tage: overdue,

        durchgaenge_gesamt: agg?.durchgaenge_gesamt || 0,
        sum_schnitt_m3_total: +(agg?.sum_schnitt_m3_total || 0),

        work: agg?.work || { rs: 0, hs: 0, ss: 0, bp: 0, grau: 0, l: 0, wk: 0, m: 0 },
        arbeitstage: arbeits,
      };
    });

    return res.status(200).json({ ok: true, items });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
