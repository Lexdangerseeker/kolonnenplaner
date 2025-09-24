// src/pages/naechster.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type WorkCounts = {
  rs: number; hs: number; ss: number; bp: number; grau: number; l: number; wk: number; m: number;
};

type Item = {
  baustelle_id: string;
  nummer: string | null;
  name: string | null;
  adresse: string | null;
  plz: string | null;
  ort: string | null;
  projekt_nr: string | null;
  kunden_nr: string | null;

  erster_durchgang: string | null;       // aus API (wir verwenden für Fallback)
  rhythmus_tage: number | null;          // aus API (Default clientseitig 21)
  naechster_faellig_am: string | null;   // aus API (wir rechnen sicherheitshalber auch selbst)
  ueberfaellig_tage: number;             // aus API (wir rechnen zur Sicherheit selbst)

  durchgaenge_gesamt: number;
  geplant_count: number;
  erledigt_count: number;

  sum_hours: number;
  sum_ma_hours: number;
  sum_schnitt_m3_total: number;

  work: WorkCounts;
  arbeitstage: string[];                 // erledigt-Daten im Zeitraum (ISO)
};

function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
function diffDays(aISO: string, bISO: string) {
  const a = new Date(aISO + "T00:00:00Z").getTime();
  const b = new Date(bISO + "T00:00:00Z").getTime();
  return Math.round((a - b) / (24 * 3600 * 1000));
}
function fmtDE(iso?: string | null) {
  if (!iso) return "—";
  const [y,m,d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/** aus arbeitstage (distinct erledigt-Tage) den letzten (max) nehmen; Fallback: erster_durchgang */
function computeLetzterDurchgang(x: Item): string | null {
  const ds = (x.arbeitstage || []).slice().sort(); // ISO sort => chronologisch
  if (ds.length) return ds[ds.length - 1];
  return x.erster_durchgang; // Notnagel
}

/** nächste Fälligkeit aus letztem Durchgang + Rhythmus; falls in Vergangenheit, iterativ erhöhen */
function computeNextFrom(lastISO: string | null, rhythm: number, refISO = todayISO()): string | null {
  if (!lastISO || !rhythm || rhythm <= 0) return null;
  let n = lastISO;
  while (addDaysISO(n, rhythm) <= refISO) {
    n = addDaysISO(n, rhythm);
  }
  return n;
}

export default function NaechsterPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Zeitraum: wir holen die letzten 90 Tage und 30 Tage in die Zukunft, damit "letzter Durchgang"
  // aus arbeitstage meist vorhanden ist.
  const [from] = useState(addDaysISO(todayISO(), -90));
  const [to] = useState(addDaysISO(todayISO(), +30));

  async function load() {
    setBusy(true); setErr(null);
    try {
      const u = new URLSearchParams({ from, to });
      const r = await fetch(`/api/admin/statistik/baustellen?${u.toString()}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Laden fehlgeschlagen.");
      const raw: Item[] = js.items || [];
      setItems(raw);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setItems([]);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const enhanced = useMemo(() => {
    const today = todayISO();
    return (items || []).map((b) => {
      const rhythm = b.rhythmus_tage ?? 21; // Default 21 Tage (Wunsch)
      const last = computeLetzterDurchgang(b);
      // sichere Neuberechnung der Fälligkeit (unabhängig von API-Wert)
      const next = computeNextFrom(last, rhythm, today) || b.naechster_faellig_am;
      let overdue = 0;
      let daysToDue = 9999;

      if (next) {
        const dDiff = diffDays(today, next); // >0: heute später
        if (dDiff > 0) overdue = dDiff;      // heute - next
        else daysToDue = Math.abs(dDiff);    // Zukunft
      }

      // Dringlichkeitsklasse + Farben
      let tone = "green";
      if (overdue > 0) tone = "red";
      else if (daysToDue <= 4) tone = "yellow";

      return {
        ...b,
        _computed: {
          last,
          rhythm,
          next,
          overdue,
          daysToDue,
          tone,
        },
      };
    });
  }, [items]);

  // Sortierung: erst überfällig (größte Überfälligkeit oben), dann bald fällig (wenige Tage), dann Name
  const sorted = useMemo(() => {
    return enhanced.slice().sort((a, b) => {
      const A = a._computed, B = b._computed;
      if (A.overdue !== B.overdue) return B.overdue - A.overdue; // mehr überfällig → nach oben
      if (A.overdue === 0 && B.overdue === 0) {
        if (A.daysToDue !== B.daysToDue) return A.daysToDue - B.daysToDue; // früher fällig → nach oben
      }
      return String(a.name ?? "").localeCompare(String(b.name ?? ""));
    });
  }, [enhanced]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Nächste Durchgänge</h1>
        <nav className="text-sm flex gap-3">
          <Link className="underline" href="/">Plan</Link>
          <Link className="underline" href="/einsaetze">Einsätze</Link>
          <Link className="underline" href="/baustellen">Baustellen</Link>
          <Link className="underline" href="/admin">Admin</Link>
        </nav>
      </header>

      <div className="flex items-center gap-2">
        <button className="border rounded px-3 py-1" onClick={load} disabled={busy}>
          {busy ? "Aktualisiere…" : "Aktualisieren"}
        </button>
        <div className="text-xs opacity-70">Zeitraum: {fmtDE(from)} – {fmtDE(to)}</div>
      </div>

      {err && <div className="text-sm p-2 rounded border bg-red-50">Fehler: {err}</div>}

      {!err && sorted.length === 0 && (
        <div className="text-sm opacity-70">Keine aktiven Baustellen gefunden.</div>
      )}

      {!err && sorted.length > 0 && (
        <ul className="grid gap-3">
          {sorted.map((b) => (
            <Card key={b.baustelle_id} item={b as any} />
          ))}
        </ul>
      )}
    </main>
  );
}

function Card({ item }: { item: Item & { _computed: any } }) {
  const b = item;
  const c = item._computed as {
    last: string | null;
    rhythm: number;
    next: string | null;
    overdue: number;      // >0 = überfällig
    daysToDue: number;    // 0..4 = gelb, >4 = grün
    tone: "red" | "yellow" | "green";
  };

  // Farben
  const toneMap: Record<typeof c.tone, { wrap: string; badge: string; pill: string; }> = {
    red:    { wrap: "border-red-300 bg-red-50",    badge: "bg-red-600",    pill: "bg-red-100 text-red-800" },
    yellow: { wrap: "border-yellow-300 bg-yellow-50", badge: "bg-yellow-600", pill: "bg-yellow-100 text-yellow-800" },
    green:  { wrap: "border-green-300 bg-green-50",  badge: "bg-green-600",  pill: "bg-green-100 text-green-800" },
  };

  const wrapCls = `rounded-lg border p-3 ${toneMap[c.tone].wrap}`;

  // Kompakter Modus bei niedriger Priorität (grün & >7 Tage)
  const compact = c.tone === "green" && c.daysToDue > 7;

  return (
    <li className={wrapCls}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-medium truncate">
            {b.nummer ? `${b.nummer} · ` : ""}{b.name ?? "—"}
          </div>
          <div className="text-xs opacity-80 truncate">
            {b.adresse ? `${b.adresse}, ` : ""}{b.plz ?? ""} {b.ort ?? ""}
          </div>

          {/* Status-Zeile */}
          <div className="mt-1 text-xs flex flex-wrap items-center gap-2">
            {c.overdue > 0 ? (
              <span className={`inline-flex items-center px-2 py-0.5 rounded ${toneMap[c.tone].pill}`}>
                Überfällig um {c.overdue} {c.overdue === 1 ? "Tag" : "Tage"}
              </span>
            ) : (
              <span className={`inline-flex items-center px-2 py-0.5 rounded ${toneMap[c.tone].pill}`}>
                Fällig in {c.daysToDue} {c.daysToDue === 1 ? "Tag" : "Tagen"}
              </span>
            )}
            <span className="opacity-80">· Letzter Durchgang: <strong>{fmtDE(c.last)}</strong></span>
            <span className="opacity-80">· Rhythmus: <strong>{c.rhythm} Tage</strong></span>
            {c.next && <span className="opacity-80">· Nächster Termin: <strong>{fmtDE(c.next)}</strong></span>}
          </div>

          {/* kompakt: keine weiteren Details */}
          {!compact && (
            <>
              {/* Work-Flags als Badges */}
              <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
                <Badge label="RS" value={b.work?.rs ?? 0} />
                <Badge label="HS" value={b.work?.hs ?? 0} />
                <Badge label="SS" value={b.work?.ss ?? 0} />
                <Badge label="BP" value={b.work?.bp ?? 0} />
                <Badge label="Grau" value={b.work?.grau ?? 0} />
                <Badge label="L" value={b.work?.l ?? 0} />
                <Badge label="WK" value={b.work?.wk ?? 0} />
                <Badge label="M" value={b.work?.m ?? 0} />
              </div>

              {/* Summen */}
              <div className="mt-1 text-xs opacity-80">
                Einsätze erledigt: <strong>{b.erledigt_count}</strong> ·
                &nbsp;Σ Std.: <strong>{Number(b.sum_hours || 0).toFixed(2)}</strong> ·
                &nbsp;Σ MA-Std.: <strong>{Number(b.sum_ma_hours || 0).toFixed(2)}</strong> ·
                &nbsp;Σ m³: <strong>{Number(b.sum_schnitt_m3_total || 0).toFixed(2)}</strong>
              </div>
            </>
          )}
        </div>

        {/* Dringlichkeits-Badge (groß) */}
        <div className="shrink-0">
          <div className={`text-[10px] text-white rounded px-2 py-0.5 text-center ${toneMap[c.tone].badge}`}>
            {c.overdue > 0 ? "ÜBERFÄLLIG" : c.daysToDue <= 4 ? "BALD FÄLLIG" : "IM RHYTHMUS"}
          </div>
        </div>
      </div>
    </li>
  );
}

function Badge({ label, value }: { label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1 border rounded px-2 py-0.5 bg-white/70">
      <span>{label}</span>
      <span className="font-mono">{value}</span>
    </span>
  );
}
