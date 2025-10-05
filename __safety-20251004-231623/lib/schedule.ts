// src/lib/schedule.ts
// Einfache, vercel-sichere Datums-Utilities & zentrale Plan-Logik (ohne Zeitzonen-Fallen)

export function isoToday(): string {
  const d = new Date();
  // Tagesarithmetik immer in UTC!
  const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const dt = new Date(utc);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysISO(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = Date.UTC(y, (m || 1) - 1, (d || 1) + n);
  const dt = new Date(t);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function diffDays(aISO: string, bISO: string): number {
  const [ay, am, ad] = aISO.split("-").map(Number);
  const [by, bm, bd] = bISO.split("-").map(Number);
  const ta = Date.UTC(ay, (am || 1) - 1, (ad || 1));
  const tb = Date.UTC(by, (bm || 1) - 1, (bd || 1));
  return Math.round((ta - tb) / 86400000);
}

/**
 * Ermittelt letztes erledigtes Datum aus einer Liste Einsätze.
 * Erwartet rows mit { status, datum, baustelle_id }.
 */
export function lastDoneFrom(rows: any[], baustelleId: string): string | null {
  let max: string | null = null;
  for (const r of rows) {
    if (String(r.baustelle_id) !== baustelleId) continue;
    if (String(r.status || "") !== "erledigt") continue;
    const d = String(r.datum || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    if (!max || d > max) max = d;
  }
  return max;
}

/** Nächster Termin = letzterDurchgang + rhythmus (genau EIN Mal). */
export function nextDue(lastDoneISO: string | null, rhythmusTage: number | null): string | null {
  const ryt = Number(rhythmusTage || 0);
  if (!lastDoneISO || !ryt || !Number.isFinite(ryt)) return null;
  return addDaysISO(lastDoneISO, ryt);
}

/** Überfälligkeit: +Tage wenn heute > naechster, sonst <=0 */
export function overdueDays(todayISO: string, nextISO: string | null): number {
  if (!nextISO) return 0;
  return Math.max(0, diffDays(todayISO, nextISO));
}
