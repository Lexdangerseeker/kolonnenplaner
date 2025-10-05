import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

/**
 * MonatsÃ¼bersicht (Admin):
 * - NRW-Feiertage automatisch
 * - Soll: Moâ€“Do 8h, Fr 7h, Sa/So 0h, Feiertage auf Moâ€“Fr wie Wochentag
 * - Ist: 15-Minuten-Rundung + Winter-Regel (00:00â€“07:30 zusÃ¤tzlich, wenn [#winter] in note)
 * - Antwort pro MA: Summen + tage[] (datum, wtag, feiertag, soll, ist)
 */

const MIN_PER_Q = 15;
const WINTER_LIMIT_MIN = 7 * 60 + 30; // 07:30

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}
function parseMonthRange(month: string): { from: string; to: string; days: string[] } {
  // month: "YYYY-MM"
  const [Y, M] = month.split("-").map((v) => parseInt(v, 10));
  const start = new Date(Y, M - 1, 1);
  const end = new Date(Y, M, 0); // letzter Tag des Monats
  const days: string[] = [];
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) days.push(toYMD(d));
  return { from: toYMD(start), to: toYMD(end), days };
}

// Ostersonntag (Meeus/Jones/Butcher)
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mrz, 4=Apr
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}
function buildNRWHolidays(year: number): Set<string> {
  const set = new Set<string>();
  const easter = easterSunday(year);
  const add = (d: Date) => set.add(toYMD(d));
  // Bewegliche: Karfreitag(-2), Ostermontag(+1), Christi Himmelfahrt(+39), Pfingstmontag(+50), Fronleichnam(+60)
  add(addDays(easter, -2));
  add(addDays(easter, +1));
  add(addDays(easter, +39));
  add(addDays(easter, +50));
  add(addDays(easter, +60));
  // Feste: Neujahr, Tag der Arbeit, Tag der Dt. Einheit, Allerheiligen, 1.+2. Weihnachtstag
  add(new Date(year, 0, 1));   // 01.01
  add(new Date(year, 4, 1));   // 01.05
  add(new Date(year, 9, 3));   // 03.10
  add(new Date(year, 10, 1));  // 01.11
  add(new Date(year, 11, 25)); // 25.12
  add(new Date(year, 11, 26)); // 26.12
  return set;
}
function hmToMin(hm: string | null): number | null {
  if (hm == null) return null;
  const s = String(hm).trim().replace(".", ":");
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (Number.isNaN(h) || Number.isNaN(mi)) return null;
  return h * 60 + mi; // Sekunden ignorieren
}
function roundQuarter(mins: number) {
  return Math.max(0, Math.round(mins / MIN_PER_Q) * MIN_PER_Q);
}
function hasWinterTag(note?: string | null) {
  if (!note) return false;
  return /\[#winter\]|\B#winter\b/i.test(note);
}
function weekdayYMD(ymd: string): number {
  // 0=So,1=Mo,...6=Sa
  const [Y, M, D] = ymd.split("-").map((v) => parseInt(v, 10));
  return new Date(Y, M - 1, D).getDay();
}
function sollFor(ymd: string, feiertage: Set<string>): number {
  const w = weekdayYMD(ymd); // 0=So,1=Mo,...6=Sa
  const isFeiertag = feiertage.has(ymd);
  // Feiertag auf Moâ€“Fr bekommt Soll entsprechend Wochentag
  if (w >= 1 && w <= 4) return 8.0; // Moâ€“Do
  if (w === 5) return 7.0;          // Fr
  // Wochenende
  return 0.0;
}
function sollEffective(ymd: string, feiertage: Set<string>): number {
  const w = weekdayYMD(ymd);
  const isFeiertag = feiertage.has(ymd);
  if (w >= 1 && w <= 5 && isFeiertag) {
    // Feiertag am Werktag: Soll gutgeschrieben (Moâ€“Do 8, Fr 7)
    return w === 5 ? 7.0 : 8.0;
  }
  // sonst normales Soll (WE 0)
  return sollFor(ymd, feiertage);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).end(); }
  try {
    const monthParam = String(req.query.month || "").trim();
    const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : toYMD(new Date()).slice(0,7);

    const { from, to, days } = parseMonthRange(month);
    const year = parseInt(month.slice(0, 4), 10);
    const feiertage = buildNRWHolidays(year);

    const sb = getSupabaseAdmin();

    // Mitarbeitende (fÃ¼r Namen)
    const mi = await sb
      .from("mitarbeiter")
      .select("id, nachname, vorname");

    if (mi.error) return res.status(400).json({ error: mi.error.message });

    // Arbeitszeit-EintrÃ¤ge im Monat
    const az = await sb
      .from("ma_arbeitszeit")
      .select("*")
      .gte("datum", from)
      .lte("datum", to);

    if (az.error) return res.status(400).json({ error: az.error.message });

    // Map Mitarbeiter
    type MARec = { id: string; nachname?: string; vorname?: string };
    const maMap = new Map<string, MARec>();
    (mi.data || []).forEach((m: any) => maMap.set(String(m.id), { id: String(m.id), nachname: m.nachname, vorname: m.vorname }));

    // Vorstruktur pro MA mit allen Tagen (fÃ¼r Soll)
    type TagRec = { datum: string; wtag: number; feiertag: boolean; soll: number; ist: number };
    type OutMA = {
      ma_id: string;
      nachname?: string;
      vorname?: string;
      soll: number;
      ist: number;
      delta: number;
      tage: TagRec[];
    };
    const out = new Map<string, OutMA>();

    function ensureMA(ma_id: string): OutMA {
      if (!out.has(ma_id)) {
        const base: OutMA = {
          ma_id,
          nachname: maMap.get(ma_id)?.nachname || "",
          vorname: maMap.get(ma_id)?.vorname || "",
          soll: 0,
          ist: 0,
          delta: 0,
          tage: [],
        };
        // alle Tage mit Soll vorbereiten
        for (const d of days) {
          const w = weekdayYMD(d);
          const isF = feiertage.has(d);
          const s = sollEffective(d, feiertage);
          base.tage.push({ datum: d, wtag: w, feiertag: isF, soll: s, ist: 0 });
          base.soll += s;
        }
        out.set(ma_id, base);
      }
      return out.get(ma_id)!;
    }

    // Ist je Tag/Mitarbeiter auf Basis der EintrÃ¤ge
    const entries = (az.data || []) as any[];
    for (const r of entries) {
      const ma_id = String(r.ma_id);
      const d = String(r.datum);
      const ma = ensureMA(ma_id);
      const tag = ma.tage.find(t => t.datum === d);
      if (!tag) continue;

      if (r.art === "arbeit") {
        const start = hmToMin(r.time_von);
        const end = hmToMin(r.time_bis);
        const pause = Number(r.pause_min ?? 0);
        if (start != null && end != null) {
          const raw = Math.max(0, end - start);
          const net = Math.max(0, raw - pause);
          const netRounded = roundQuarter(net);

          // Winter-Regel?
          let weighted = net;
          if (hasWinterTag(r.note)) {
            const early = Math.max(0, Math.min(end, WINTER_LIMIT_MIN) - Math.min(start, WINTER_LIMIT_MIN));
            weighted = net + Math.max(0, early);
          }
          const weightedRounded = roundQuarter(weighted);

          tag.ist += +(weightedRounded / 60).toFixed(2);
        }
      } else {
        // Urlaub/Krank/Sonstiges zÃ¤hlt nicht zur Ist-Zeit (nur Soll wirksam)
      }
    }

    // Summen/Deltas je MA finalisieren
    for (const ma of out.values()) {
      // Rundung der Tagessummen auf 2 Nachkommastellen bereits erfolgt
      ma.ist = +(ma.tage.reduce((s, t) => s + (t.ist || 0), 0)).toFixed(2);
      ma.soll = +(ma.soll.toFixed(2));
      ma.delta = +((ma.ist - ma.soll).toFixed(2));
    }

    // Nur Mitarbeitende mit Bezug? -> wir geben alle aus (auch ohne EintrÃ¤ge), damit Soll sichtbar ist
    for (const m of maMap.values()) ensureMA(m.id);

    // Sortieren nach Nachname, dann Vorname
    const items = Array.from(out.values()).sort((a, b) => {
      const an = (a.nachname || "").localeCompare(b.nachname || "", "de");
      if (an !== 0) return an;
      return (a.vorname || "").localeCompare(b.vorname || "", "de");
    });

    res.status(200).json({ month, from, to, items });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
