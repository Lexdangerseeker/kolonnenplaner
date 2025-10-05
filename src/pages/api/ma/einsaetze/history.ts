// src/pages/api/admin/statistik/baustellen.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

type BaustelleOut = {
  baustelle_id: string;
  nummer: string | null;
  name: string | null;
  adresse: string | null;
  plz: string | null;
  ort: string | null;
  projekt_nr: string | null;
  kunden_nr: string | null;

  erster_durchgang: string | null;
  rhythmus_tage: number | null;
  naechster_faellig_am: string | null;
  ueberfaellig_tage: number;

  last_erledigt_am: string | null;
  last_erledigt_info: string | null;

  durchgaenge_gesamt: number; // distinct erledigt-Tage im Zeitraum
  geplant_count: number;
  erledigt_count: number;

  sum_hours: number;      // erledigt im Zeitraum
  sum_ma_hours: number;   // erledigt im Zeitraum
  sum_schnitt_m3_total: number; // Ã¼ber alle Zeiten (gesamt)

  work: { rs: number; hs: number; ss: number; bp: number; grau: number; l: number; wk: number; m: number };

  arbeitstage: string[]; // distinct erledigt-Tage im Zeitraum (ISO)
};

function toHM(s?: string | null) {
  if (!s) return null;
  const t = String(s);
  const m = t.match(/^(\d{1,2})[:.,-]?(\d{2})$/);
  if (m) return `${String(+m[1]).padStart(2, "0")}:${String(+m[2]).padStart(2, "0")}`;
  if (/^\d{2}:\d{2}$/.test(t)) return t.slice(0, 5);
  return null;
}
function diffHours(von?: string | null, bis?: string | null) {
  const a = toHM(von);
  const b = toHM(bis);
  if (!a || !b) return 0;
  const [vh, vm] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  const mins = bh * 60 + bm - (vh * 60 + vm);
  return Math.max(0, mins) / 60;
}
function isoToday(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function daysDiff(aISO: string, bISO: string) {
  const a = new Date(aISO + "T00:00:00Z").getTime();
  const b = new Date(bISO + "T00:00:00Z").getTime();
  return Math.round((a - b) / (24 * 3600 * 1000));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const sb = getSupabaseAdmin();

    const from = String(req.query.from || "").slice(0, 10);
    const to = String(req.query.to || "").slice(0, 10);
    const q = (req.query.q ? String(req.query.q) : "").trim().toLowerCase();

    if (!from || !to) {
      return res.status(400).json({ error: "from/to fehlen oder sind ungÃ¼ltig (YYYY-MM-DD)." });
    }

    // 1) Aktive Baustellen
    const bq = await sb
      .from("baustelle")
      .select("id, nummer, name, adresse, plz, ort, aktiv, projekt_nr, kunden_nr")
      .eq("aktiv", true)
      .order("nummer", { ascending: true });

    if (bq.error) throw bq.error;
    let baustellen = (bq.data || []) as any[];

    if (q) {
      baustellen = baustellen.filter((b) => {
        const hay = [
          String(b.nummer ?? "").toLowerCase(),
          String(b.name ?? "").toLowerCase(),
          String(b.adresse ?? "").toLowerCase(),
          String(b.plz ?? "").toLowerCase(),
          String(b.ort ?? "").toLowerCase(),
          String(b.projekt_nr ?? "").toLowerCase(),
          String(b.kunden_nr ?? "").toLowerCase(),
        ].join(" ");
        return hay.includes(q);
      });
    }

    const ids = baustellen.map((b) => b.id);
    if (ids.length === 0) {
      return res.status(200).json({ ok: true, items: [], count: 0 });
    }

    const today = isoToday();

    // 2) EinsÃ¤tze im Zeitraum (fÃ¼r ZÃ¤hler/Arbeitstage/Summen/Work)
    const eq = await sb
      .from("einsatz")
      .select(
        "id, baustelle_id, datum, status, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, schnittgut_sum_m3, work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell"
      )
      .in("baustelle_id", ids)
      .gte("datum", from)
      .lte("datum", to);

    if (eq.error) throw eq.error;
    const einsaetzeRange = (eq.data || []) as any[];

    // 3) Alle erledigt-Daten (global, fÃ¼r min/max) â€“ nur Datum + ID (schlank)
    const eAllDatesQ = await sb
      .from("einsatz")
      .select("baustelle_id, datum, status")
      .eq("status", "erledigt")
      .in("baustelle_id", ids)
      .order("datum", { ascending: true });

    if (eAllDatesQ.error) throw eAllDatesQ.error;
    const erledigtDatesAll = (eAllDatesQ.data || []) as Array<{ baustelle_id: string; datum: string; status: string }>;

    // Maps: erster erledigt (min) + letzter erledigt (max)
    const firstDoneByB = new Map<string, string>();
    const lastDoneByB = new Map<string, string>();
    for (const r of erledigtDatesAll) {
      const k = r.baustelle_id;
      const d = String(r.datum);
      if (!firstDoneByB.has(k) || d < (firstDoneByB.get(k) as string)) firstDoneByB.set(k, d);
      if (!lastDoneByB.has(k) || d > (lastDoneByB.get(k) as string)) lastDoneByB.set(k, d);
    }

    // 4) Details zum letzten erledigten (fÃ¼r Info-String). Wir holen alle Zeilen fÃ¼r die letzten Datumswerte.
    const lastDates = Array.from(lastDoneByB.values());
    let lastDetailRows: any[] = [];
    if (lastDates.length) {
      // Ein Select Ã¼ber alle IDs + alle lastDates; wir picken spÃ¤ter je Baustelle das passende Paar.
      const sel = await sb
        .from("einsatz")
        .select("*")
        .in("baustelle_id", ids)
        .in("datum", lastDates)
        .eq("status", "erledigt");
      if (!sel.error) {
        lastDetailRows = sel.data || [];
      }
    }
    const lastDetailMap = new Map<string, any>(); // key = baustelle_id
    for (const r of lastDetailRows) {
      const k = r.baustelle_id as string;
      const wantDate = lastDoneByB.get(k);
      if (r.datum === wantDate && !lastDetailMap.has(k)) {
        lastDetailMap.set(k, r);
      }
    }

    // 5) NÃ¤chster geplanter Termin (falls vorhanden, gewinnt gegenÃ¼ber Rhythmus-Berechnung)
    const plannedQ = await sb
      .from("einsatz")
      .select("baustelle_id, datum, status")
      .eq("status", "geplant")
      .in("baustelle_id", ids)
      .gte("datum", today)
      .order("datum", { ascending: true });

    if (plannedQ.error) throw plannedQ.error;
    const plannedRows = (plannedQ.data || []) as Array<{ baustelle_id: string; datum: string; status: string }>;
    const nextPlannedByB = new Map<string, string>();
    for (const r of plannedRows) {
      const k = r.baustelle_id;
      const d = String(r.datum);
      const cur = nextPlannedByB.get(k);
      if (!cur || d < cur) nextPlannedByB.set(k, d);
    }

    // 6) Summe mÂ³ Ã¼ber alle Zeiten
    const eM3 = await sb
      .from("einsatz")
      .select("baustelle_id, schnittgut_sum_m3")
      .in("baustelle_id", ids);
    if (eM3.error) throw eM3.error;
    const allM3 = (eM3.data || []) as any[];
    const m3TotalByB = new Map<string, number>();
    for (const e of allM3) {
      const k = e.baustelle_id as string;
      const v = Number(e.schnittgut_sum_m3 || 0);
      if (!Number.isFinite(v)) continue;
      m3TotalByB.set(k, (m3TotalByB.get(k) || 0) + v);
    }

    // 7) Voraggregationen fÃ¼r Range
    const byBRange = new Map<string, any[]>();
    for (const e of einsaetzeRange) {
      const k = e.baustelle_id as string;
      const arr = byBRange.get(k) || [];
      arr.push(e);
      byBRange.set(k, arr);
    }

    const out: BaustelleOut[] = [];
    for (const b of baustellen) {
      const k = b.id as string;
      const eList = byBRange.get(k) || [];

      // ZÃ¤hler im Zeitraum
      const geplant = eList.filter((e) => String(e.status || "") === "geplant").length;
      const erledigt = eList.filter((e) => String(e.status || "") === "erledigt").length;

      // DurchgÃ¤nge gesamt = distinct erledigt-Tage im Zeitraum
      const erledigtDates = Array.from(
        new Set(
          eList
            .filter((e) => String(e.status || "") === "erledigt")
            .map((e) => String(e.datum))
        )
      ).sort();
      const durchgaengeGesamt = erledigtDates.length;
      const arbeitstage = erledigtDates;

      // Summen im Zeitraum (erledigt-only)
      let sumH = 0;
      let sumMA = 0;
      for (const e of eList) {
        if (String(e.status || "") !== "erledigt") continue;
        const h = typeof e.dauer_hours === "number" ? Number(e.dauer_hours) : diffHours(e.time_von, e.time_bis);
        const crew = Math.max(1, Number(e.crew_size || 1));
        const ma = typeof e.mitarbeiterstunden === "number" ? Number(e.mitarbeiterstunden) : h * crew;
        sumH += h;
        sumMA += ma;
      }

      // Work-Flags: Anzahl erledigter EinsÃ¤tze im Zeitraum mit Flag=true
      const work = {
        rs: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_rs).length,
        hs: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_hs).length,
        ss: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_ss).length,
        bp: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_bp).length,
        grau: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_grau).length,
        l: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_l).length,
        wk: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_wk).length,
        m: eList.filter((e) => String(e.status || "") === "erledigt" && !!e.work_muell).length,
      };

      // Erster & letzter erledigter Durchgang (global)
      const erster = firstDoneByB.get(k) ?? null;
      const last = lastDoneByB.get(k) ?? null;

      // last_erledigt_info (kompakt)
      let lastInfo: string | null = null;
      const lastRow = lastDetailMap.get(k);
      if (last && lastRow) {
        const von = toHM(lastRow.time_von) || "â€”";
        const bis = toHM(lastRow.time_bis) || "â€”";
        const p = Number((lastRow as any).pause_min ?? 0);
        const m3 = Number(lastRow.schnittgut_sum_m3 || 0);
        const parts = [`${von}â€“${bis}`];
        if (p > 0) parts.push(`Pause ${p} min`);
        if (Number.isFinite(m3) && m3 > 0) parts.push(`${m3.toFixed(2)} mÂ³`);
        lastInfo = parts.join(", ");
      }

      // NÃ¤chster fÃ¤llig: bevorzugt geplanten Termin, sonst aus Rhythmus (Default 14 Tage)
      const rhythm = 14;
      let naechster: string | null = null;
      if (nextPlannedByB.has(k)) {
        naechster = nextPlannedByB.get(k)!;
      } else if (erster) {
        let n = erster;
        while (addDaysISO(n, rhythm) <= today) {
          n = addDaysISO(n, rhythm);
        }
        naechster = n;
      }

      let overdue = 0;
      if (naechster) {
        const diff = daysDiff(today, naechster);
        overdue = Math.max(0, -diff); // diff < 0 => Ã¼berfÃ¤llig
      }

      out.push({
        baustelle_id: k,
        nummer: b.nummer ?? null,
        name: b.name ?? null,
        adresse: b.adresse ?? null,
        plz: b.plz ?? null,
        ort: b.ort ?? null,
        projekt_nr: b.projekt_nr ?? null,
        kunden_nr: b.kunden_nr ?? null,

        erster_durchgang: erster,
        rhythmus_tage: 14, // Default; tatsÃ¤chliche FÃ¤lligkeit kann durch geplanten Termin kommen
        naechster_faellig_am: naechster,
        ueberfaellig_tage: overdue,

        last_erledigt_am: last ?? null,
        last_erledigt_info: lastInfo,

        durchgaenge_gesamt: durchgaengeGesamt,
        geplant_count: geplant,
        erledigt_count: erledigt,

        sum_hours: Math.round(sumH * 100) / 100,
        sum_ma_hours: Math.round(sumMA * 100) / 100,
        sum_schnitt_m3_total: Math.round((m3TotalByB.get(k) || 0) * 100) / 100,

        work,
        arbeitstage,
      });
    }

    return res.status(200).json({ ok: true, count: out.length, items: out });
  } catch (e: any) {
    console.error("statistik/baustellen error:", e?.message || e);
    return res.status(500).json({ error: e?.message || String(e) || "Unbekannter Fehler" });
  }
}
