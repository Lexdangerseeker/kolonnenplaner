// src/pages/api/admin/zeiten/monatsuebersicht.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

type DayRow = { datum: string; wtag: number; feiertag: boolean; soll: number; ist: number };
type MitarbeiterOut = {
  ma: { id: string; name: string };
  monat: string;
  soll: number;
  ist: number;
  delta: number;
  tage: DayRow[];
};

function parseMonth(input?: string): { ym: string; y: number; m: number } {
  const now = new Date();
  const m = String(input || "").trim().match(/^(\d{4})-(\d{2})$/);
  const y = m ? Number(m[1]) : now.getUTCFullYear();
  const mon = m ? Number(m[2]) : now.getUTCMonth() + 1;
  return { ym: `${y}-${String(mon).padStart(2, "0")}`, y, m: mon };
}

function monthRangeUTC(y: number, m: number) {
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  return { start, end, startISO: start.toISOString().slice(0, 10), endISO: end.toISOString().slice(0, 10) };
}

function normalizeHM(input?: unknown): string | null {
  if (input == null) return null;
  const s = String(input).trim();
  if (!s) return null;
  // 7,30 / 7.30 / 7:30 / 730 / 07:30
  const mComma = s.match(/^(\d{1,2})[,:.](\d{1,2})$/);
  if (mComma) {
    const h = Math.min(23, Math.max(0, parseInt(mComma[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mComma[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const mPlain = s.match(/^(\d{1,2})(\d{2})$/);
  if (mPlain) {
    const h = Math.min(23, Math.max(0, parseInt(mPlain[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mPlain[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const mColon = s.match(/^(\d{1,2}):(\d{2})$/);
  if (mColon) {
    const h = Math.min(23, Math.max(0, parseInt(mColon[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mColon[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  return null;
}

function diffHoursGeneric(start: unknown, ende: unknown, pause: unknown): number {
  const a = normalizeHM(start);
  const b = normalizeHM(ende);
  if (!a || !b) return 0;
  const [sh, sm] = a.split(":").map((n) => parseInt(n, 10));
  const [eh, em] = b.split(":").map((n) => parseInt(n, 10));
  let mins = eh * 60 + em - (sh * 60 + sm);
  const p = Math.max(0, Math.floor(Number(pause ?? 0)));
  mins = Math.max(0, mins - p);
  return Math.max(0, Math.round((mins / 60) * 100) / 100);
}

// liest generisch mögliche Feldnamen aus einem Row-Objekt
function getField<T = any>(row: any, names: string[], fallback?: T): T | undefined {
  for (const n of names) {
    if (row != null && Object.prototype.hasOwnProperty.call(row, n) && row[n] != null) {
      return row[n] as T;
    }
  }
  return fallback;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const sb = getSupabaseAdmin();

    const { ym, y, m } = parseMonth(String(req.query.month || ""));
    const { start, end, startISO, endISO } = monthRangeUTC(y, m);

    // Mitarbeiter laden
    const maQ = await sb.from("mitarbeiter").select("id, name, nachname").order("nachname", { ascending: true });
    if (maQ.error) return res.status(500).json({ error: maQ.error.message });
    const mitarbeiter: Array<{ id: string; name?: string | null; nachname?: string | null }> = maQ.data || [];

    // Arbeitszeiten holen – mehrstufige Fallback-Strategie
    type AZ = Record<string, any>;
    let azQ = await sb
      .from("arbeitszeit")
      .select("mitarbeiter_id, datum, stunden, start_hm, ende_hm, pause_min")
      .gte("datum", startISO)
      .lte("datum", endISO);

    if (azQ.error && (azQ.error.code === "42703" || /does not exist/i.test(azQ.error.message))) {
      // Versuch 2: time_von/time_bis
      azQ = await sb
        .from("arbeitszeit")
        .select("mitarbeiter_id, datum, stunden, time_von, time_bis, pause_min")
        .gte("datum", startISO)
        .lte("datum", endISO);
    }

    if (azQ.error && (azQ.error.code === "42703" || /does not exist/i.test(azQ.error.message))) {
      // Versuch 3: alles nehmen und später dynamisch auswerten
      azQ = await sb
        .from("arbeitszeit")
        .select("*")
        .gte("datum", startISO)
        .lte("datum", endISO);
    }

    if (azQ.error) return res.status(500).json({ error: azQ.error.message });
    const arbeitszeiten: AZ[] = (azQ.data || []) as AZ[];

    // Feiertage
    const ftQ = await sb.from("feiertag").select("datum").gte("datum", startISO).lte("datum", endISO);
    const feiertageSet = new Set<string>((ftQ.error ? [] : (ftQ.data || [])).map((f: any) => String(f.datum)));

    // Alle Tage des Monats
    const tage: string[] = [];
    for (let d = new Date(start); d <= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1))) {
      tage.push(d.toISOString().slice(0, 10));
    }

    // Ist-Index je (MA, Datum)
    const istMap = new Map<string, Map<string, number>>();
    for (const r of arbeitszeiten) {
      const maId = String(
        getField(r, ["mitarbeiter_id", "ma_id", "user_id", "mitarbeiter", "ma"], "")
      );
      const dt = String(getField(r, ["datum", "date", "tag"], ""));
      if (!maId || !dt) continue;

      let hrs: number | null = null;

      const stunden = getField<number>(r, ["stunden", "hours", "dauer_hours"]);
      if (typeof stunden === "number" && Number.isFinite(stunden)) {
        hrs = Math.max(0, Number(stunden));
      } else {
        const startHM = getField<string>(r, ["start_hm", "time_von", "start", "von"]);
        const endeHM = getField<string>(r, ["ende_hm", "time_bis", "end", "bis"]);
        const pause = getField<number>(r, ["pause_min", "pause", "pause_minutes"], 0);
        hrs = diffHoursGeneric(startHM, endeHM, pause);
      }

      if (!istMap.has(maId)) istMap.set(maId, new Map());
      const m2 = istMap.get(maId)!;
      m2.set(dt, (m2.get(dt) || 0) + (hrs ?? 0));
    }

    // Ausgabe je Mitarbeiter
    const out: MitarbeiterOut[] = [];
    for (const ma of mitarbeiter) {
      const maId = ma.id;
      const display = (ma.name?.trim() || ma.nachname?.trim() || ma.id).toString();

      const perDay: DayRow[] = [];
      let sollSum = 0;
      let istSum = 0;

      for (const dt of tage) {
        const d = new Date(dt + "T00:00:00Z");
        const w = d.getUTCDay(); // 0 So ... 6 Sa
        const isFeiertag = feiertageSet.has(dt);

        // Soll: Mo–Do 8h, Fr 7h, Sa/So 0h (Feiertage: gleicher Soll wie Werktag)
        let soll = 0;
        if (w >= 1 && w <= 4) soll = 8;
        else if (w === 5) soll = 7;

        const ist = istMap.get(maId)?.get(dt) || 0;

        perDay.push({ datum: dt, wtag: w, feiertag: isFeiertag, soll, ist });
        sollSum += soll;
        istSum += ist;
      }

      out.push({
        ma: { id: maId, name: display },
        monat: ym,
        soll: Math.round(sollSum * 100) / 100,
        ist: Math.round(istSum * 100) / 100,
        delta: Math.round((istSum - sollSum) * 100) / 100,
        tage: perDay,
      });
    }

    return res.status(200).json({ ok: true, month: ym, from: startISO, to: endISO, items: out });
  } catch (e: any) {
    console.error("monatsuebersicht error:", e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
