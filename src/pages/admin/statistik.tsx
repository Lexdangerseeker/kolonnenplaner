import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

/** -------- Helpers -------- */
function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function addDaysISO(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function toCSV(rows: any[], header?: string[]): string {
  if (!rows?.length) return "";
  const cols = header ?? Object.keys(rows[0]);
  const esc = (v: any) => {
    const s = v == null ? "" : String(v);
    if (s.includes(";") || s.includes('"') || s.includes("\n")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [cols.join(";")].concat(rows.map(r => cols.map(c => esc(r[c])).join(";")));
  return lines.join("\n");
}
function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function fmtDE(iso?: string | null): string {
  if (!iso) return "-";
  const [y, m, d] = String(iso).split("-");
  return `${d}.${m}.${y}`;
}

/** -------- Types (nur das, was wir rendern) -------- */
type MonatsZeile = {
  mitarbeiter_id: string;
  name: string;
  monat: string;         // YYYY-MM
  soll_stunden: number;  // Minuten oder Stunden? wir nehmen Stunden als Zahl
  ist_stunden: number;
  delta_stunden: number;
};

type ExtraRow = {
  id: string;
  datum: string;         // YYYY-MM-DD
  baustelle: string;
  titel: string;
  menge: string | number | null;
  notiz: string | null;
  stunden: number | null;
};

type KPIBaustelle = {
  baustelle_id: string;
  nummer: number | null;
  name: string | null;
  projekt_nr: string | null;
  kunden_nr: string | null;

  gesamtstunden: number;
  entsorgung_m3?: number;             // summe Zeiten
  durchgaenge: number;               // anzahl pflege-durchgÃ¤nge
  work_rs: number;
  work_hs: number;
  work_ss: number;
  work_bp: number;
  work_grau: number;
  work_l: number;
  work_wk: number;
  work_m: number;
  besuchs_daten: string[];           // Liste YYYY-MM-DD
};

/** -------- Seite -------- */
export default function AdminStatistik() {
  // Tabs
  type Tab = "monate" | "extras" | "kpi";
  const [tab, setTab] = useState<Tab>("monate");

  // --- Filterzustand
  const today = todayISO();
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [from, setFrom] = useState<string>(addDaysISO(today, -31));
  const [to, setTo] = useState<string>(today);

  // --- Datenzustand
  const [monate, setMonate] = useState<MonatsZeile[]>([]);
  const [extras, setExtras] = useState<ExtraRow[]>([]);
  const [kpis, setKpis] = useState<KPIBaustelle[]>([]);

  // --- Laden/Fehler
  const [busy, setBusy] = useState<boolean>(false);
  const [err, setErr] = useState<string | null>(null);

  async function loadMonate() {
    try {
      setErr(null); setBusy(true);
      const r = await fetch(`/api/admin/statistik/monate?year=${year}`, { cache: "no-store" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Monatszeiten konnten nicht geladen werden.");
      setMonate(js.items || js.data || []);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setMonate([]);
    } finally { setBusy(false); }
  }

  async function loadExtras() {
    try {
      setErr(null); setBusy(true);
      const qs = new URLSearchParams({ from, to });
      const r = await fetch(`/api/admin/statistik/extras?${qs.toString()}`, { cache: "no-store" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Extras konnten nicht geladen werden.");
      setExtras(js.items || js.data || []);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setExtras([]);
    } finally { setBusy(false); }
  }

  async function loadKPI() {
    try {
      setErr(null); setBusy(true);
      // Diesen Endpoint nutzen wir bereits in /durchgaenge
      const qs = new URLSearchParams({ from, to, _t: String(Date.now()) });
      const r = await fetch(`/api/admin/statistik/baustellen?${qs.toString()}`, { cache: "no-store" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Baustellen-KPI konnten nicht geladen werden.");
      let list: KPIBaustelle[] = (js.items || []).map((it: any) => ({
        baustelle_id: it.baustelle_id,
        nummer: it.nummer ?? null,
        name: it.name ?? null,
        projekt_nr: it.projekt_nr ?? null,
        kunden_nr: it.kunden_nr ?? null,
        gesamtstunden: Number(it.sum_arbeitszeit_stunden ?? it.sum_hours ?? 0),
        entsorgung_m3: Number(it.sum_schnitt_m3_total ?? it.sum_m3_total ?? it.sum_schnittgut_m3_total ?? 0),
        durchgaenge: Number(it.durchgaenge_gesamt ?? it.durchgaenge ?? 0),
        work_rs: it.work?.rs ?? 0,
        work_hs: it.work?.hs ?? 0,
        work_ss: it.work?.ss ?? 0,
        work_bp: it.work?.bp ?? 0,
        work_grau: it.work?.grau ?? 0,
        work_l: it.work?.l ?? 0,
        work_wk: it.work?.wk ?? 0,
        work_m: it.work?.m ?? 0,
        besuchs_daten: Array.isArray(it.arbeitstage) ? it.arbeitstage : [],
      }));
      try {
  const qs2 = new URLSearchParams({ from, to });
  const url2 = "/api/admin/statistik/hours?" + qs2.toString();
  const r2 = await fetch(url2, { cache: "no-store" });
  const h2 = await r2.json();
  const hm = (h2 && h2.map) ? h2.map : {};
  list = list.map(x => {
    const m = hm[String(x.baustelle_id)];
    return m && m.sum_ma_hours != null
      ? { ...x, gesamtstunden: Number(m.sum_ma_hours) }
      : x;
  });
} catch {}try {
  const qsE = new URLSearchParams({ from, to });
  const urlE = "/api/admin/statistik/entsorgung?" + qsE.toString();
  const rE = await fetch(urlE, { cache: "no-store" });
  const ejs = await rE.json();
  const emap = (ejs && ejs.map) ? ejs.map : {};
  list = list.map(x => {
    const e = emap[String(x.baustelle_id)];
    // neue Eigenschaft entsorgung_m3 â€“ falls UI sie schon kennt, wird sie angezeigt,
    // sonst fÃ¼gen wir unten eine Spalte hinzu
    return (e != null) ? { ...x, entsorgung_m3: Number(e) } : x;
  });
} catch {}try {
  const qsM = new URLSearchParams({ from, to });
  const urlM = "/api/admin/statistik/baustellen?" + qsM.toString();
  const rM = await fetch(urlM, { cache: "no-store" });
  const jM = await rM.json();
  const arr = Array.isArray(jM?.items) ? jM.items : (Array.isArray(jM) ? jM : []);
  const mMap: Record<string, number> = {};

  for (const it of arr || []) {
    const id = String((it as any).baustelle_id ?? (it as any).id ?? "");
    if (!id) continue;

    // Kandidaten wie auf den Karten/Backends verwendet
    const cand = [
      (it as any).entsorgung_m3,
      (it as any).sum_schnitt_m3_total,
      (it as any).sum_m3_total,
      (it as any).sum_schnittgut_m3_total,
      (it as any).m3_total,
      (it as any).m3
    ];

    let val: number | null = null;
    for (const c of cand) {
      const n = Number(c);
      if (Number.isFinite(n)) { val = n; break; }
    }

    // Generischer Fallback: summiere alle numerischen Felder, deren Key 'm3' enthÃ¤lt
    if (val == null) {
      let acc = 0; let hit = false;
      for (const [k, v] of Object.entries(it || {})) {
        if (/m3/i.test(k) && typeof v === "number" && Number.isFinite(v)) { acc += v; hit = true; }
      }
      if (hit) val = acc;
    }

    if (val != null && !(id in mMap)) {
      // keine DoppelzÃ¤hlung â€“ erster gefundener Wert gewinnt
      mMap[id] = Number(val);
    }
  }

  // In unsere KPI-Zeilen mergen (nur Wert setzen, sonst nichts Ã¤ndern)
  list = list.map(k => {
    const v = mMap[String(k.baustelle_id)];
    return v != null ? { ...k, entsorgung_m3: Number(v) } : k;
  });
} catch {}setKpis(list);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setKpis([]);
    } finally { setBusy(false); }
  }

  // Initial: Monate + KPI + Extras laden
  useEffect(() => {
    loadMonate();
    loadKPI();
    loadExtras();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Summen/Abgeleitet
  const monateAgg = useMemo(() => {
    const map: Record<string, { name: string; soll: number; ist: number; delta: number }> = {};
    for (const z of monate) {
      const k = z.mitarbeiter_id;
      if (!map[k]) map[k] = { name: z.name, soll: 0, ist: 0, delta: 0 };
      map[k].soll += Number(z.soll_stunden || 0);
      map[k].ist += Number(z.ist_stunden || 0);
      map[k].delta += Number(z.delta_stunden || 0);
    }
    const rows = Object.entries(map).map(([id, v]) => ({ id, ...v }));
    rows.sort((a, b) => a.name.localeCompare(b.name));
    const total = rows.reduce((acc, r) => {
      acc.soll += r.soll; acc.ist += r.ist; acc.delta += r.delta; return acc;
    }, { soll: 0, ist: 0, delta: 0 });
    return { rows, total };
  }, [monate]);

  const extrasCSV = () => {
    const header = ["datum","baustelle","titel","menge","notiz","stunden"];
    downloadText(`extras_${from}_bis_${to}.csv`, toCSV(extras, header));
  };

  // --- UI ---
  return (
    <main className="p-6 max-w-7xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin Â· Statistik</h1>
        <nav className="text-sm flex items-center gap-4">
          <Link className="underline" href="/admin">â† Admin</Link>
          <Link className="underline" href="/einsaetzeMH">MA-Ansicht</Link>
          <Link className="underline" href="/durchgaenge">DurchgÃ¤nge</Link>
        </nav>
      </header>

      {err && (
        <div className="p-3 border bg-red-50 rounded text-sm">
          {err}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        <button onClick={() => setTab("monate")} className={"px-3 py-1 border rounded " + (tab==="monate"?"bg-black text-white":"bg-white")}>Monatszeiten</button>
        <button onClick={() => setTab("extras")} className={"px-3 py-1 border rounded " + (tab==="extras"?"bg-black text-white":"bg-white")}>Extras</button>
        <button onClick={() => setTab("kpi")} className={"px-3 py-1 border rounded " + (tab==="kpi"?"bg-black text-white":"bg-white")}>Baustellen-KPI</button>
      </div>

      {/* Filterleisten */}
      {tab === "monate" && (
        <section className="border rounded p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-2">
              <label className="text-sm">Jahr</label>
              <input type="number" className="border rounded px-2 py-1 w-28" value={year} onChange={(e)=>setYear(parseInt(e.target.value||String(new Date().getFullYear()),10))} />
              <button className="border rounded px-3 py-1 text-sm" onClick={loadMonate} disabled={busy}>{busy?"LÃ¤dtâ€¦":"Aktualisieren"}</button>
            </div>
            <div className="text-xs opacity-70">Summe zeigt pro Mitarbeiter **Ã¼ber alle Monate** des Jahres</div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[720px] w-full text-sm">
              <thead>
                <tr className="border-b bg-black/5">
                  <th className="text-left p-2">Mitarbeiter</th>
                  <th className="text-right p-2">Soll [h]</th>
                  <th className="text-right p-2">Ist [h]</th>
                  <th className="text-right p-2">Delta [h]</th>
                </tr>
              </thead>
              <tbody>
                {monateAgg.rows.map((r) => (
                  <tr key={r.id} className="border-b">
                    <td className="p-2">{r.name}</td>
                    <td className="p-2 text-right">{r.soll.toFixed(2)}</td>
                    <td className="p-2 text-right">{r.ist.toFixed(2)}</td>
                    <td className={"p-2 text-right " + (r.delta < 0 ? "text-red-700" : "text-green-700")}>
                      {r.delta.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t font-semibold">
                  <td className="p-2 text-right">Gesamt</td>
                  <td className="p-2 text-right">{monateAgg.total.soll.toFixed(2)}</td>
                  <td className="p-2 text-right">{monateAgg.total.ist.toFixed(2)}</td>
                  <td className={"p-2 text-right " + (monateAgg.total.delta < 0 ? "text-red-700" : "text-green-700")}>
                    {monateAgg.total.delta.toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {tab === "extras" && (
        <section className="border rounded p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-2">
              <label className="text-sm">Von</label>
              <input type="date" className="border rounded px-2 py-1" value={from} onChange={(e)=>setFrom(e.target.value)} />
              <label className="text-sm">Bis</label>
              <input type="date" className="border rounded px-2 py-1" value={to} onChange={(e)=>setTo(e.target.value)} />
              <button className="border rounded px-3 py-1 text-sm" onClick={loadExtras} disabled={busy}>{busy?"LÃ¤dtâ€¦":"Aktualisieren"}</button>
            </div>
            <div className="flex items-center gap-2">
              <button className="border rounded px-3 py-1 text-sm" onClick={extrasCSV} disabled={!extras.length}>CSV exportieren</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[800px] w-full text-sm">
              <thead>
                <tr className="border-b bg-black/5">
                  <th className="text-left p-2">Datum</th>
                  <th className="text-left p-2">Baustelle</th>
                  <th className="text-left p-2">Titel</th>
                  <th className="text-right p-2">Menge</th>
                  <th className="text-left p-2">Notiz</th>
                  <th className="text-right p-2">Stunden</th>
                </tr>
              </thead>
              <tbody>
                {extras.map((e) => (
                  <tr key={e.id} className="border-b">
                    <td className="p-2 whitespace-nowrap">{fmtDE(e.datum)}</td>
                    <td className="p-2">{e.baustelle}</td>
                    <td className="p-2">{e.titel}</td>
                    <td className="p-2 text-right">{e.menge ?? ""}</td>
                    <td className="p-2">{e.notiz ?? ""}</td>
                    <td className="p-2 text-right">{e.stunden != null ? Number(e.stunden).toFixed(2) : ""}</td>
                  </tr>
                ))}
                {!extras.length && (
                  <tr><td className="p-2 opacity-70" colSpan={6}>Keine Extras im Zeitraum.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "kpi" && (
        <section className="border rounded p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <div className="flex items-center gap-2">
              <label className="text-sm">Von</label>
              <input type="date" className="border rounded px-2 py-1" value={from} onChange={(e)=>setFrom(e.target.value)} />
              <label className="text-sm">Bis</label>
              <input type="date" className="border rounded px-2 py-1" value={to} onChange={(e)=>setTo(e.target.value)} />
              <button className="border rounded px-3 py-1 text-sm" onClick={loadKPI} disabled={busy}>{busy?"LÃ¤dtâ€¦":"Aktualisieren"}</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[1000px] w-full text-sm">
              <thead>
                <tr className="border-b bg-black/5">
                  <th className="text-left p-2">Nr.</th>
                  <th className="text-left p-2">Baustelle</th>
                  <th className="text-left p-2">Projekt-Nr.</th>
                  <th className="text-left p-2">Kunden-Nr.</th>
                  <th className="text-right p-2">Gesamtstunden</th>
              <th>Entsorgung (mÂ³)</th>
                  <th className="text-right p-2">DurchgÃ¤nge</th>
                  <th className="text-right p-2">RS</th>
                  <th className="text-right p-2">HS</th>
                  <th className="text-right p-2">SS</th>
                  <th className="text-right p-2">BP</th>
                  <th className="text-right p-2">Grau</th>
                  <th className="text-right p-2">L</th>
                  <th className="text-right p-2">WK</th>
                  <th className="text-right p-2">M</th>
                  <th className="text-left p-2">Besuchs-Daten</th>
                </tr>
              </thead>
              <tbody>
                {kpis.map((k) => (
                  <tr key={k.baustelle_id} className="border-b">
                    <td className="p-2 whitespace-nowrap">{k.nummer ?? ""}</td>
                    <td className="p-2 whitespace-nowrap">{k.name ?? ""}</td>
                    <td className="p-2 whitespace-nowrap">{k.projekt_nr ?? ""}</td>
                    <td className="p-2 whitespace-nowrap">{k.kunden_nr ?? ""}</td>
                    <td className="p-2 text-right">{Number(k.gesamtstunden || 0).toFixed(2)}</td>
              <td>{Number((k.entsorgung_m3 ?? k.sum_schnitt_m3_total ?? k.sum_m3_total ?? k.sum_schnittgut_m3_total ?? 0)).toFixed(2)}</td>
                    <td className="p-2 text-right">{k.durchgaenge}</td>
                    <td className="p-2 text-right">{k.work_rs}</td>
                    <td className="p-2 text-right">{k.work_hs}</td>
                    <td className="p-2 text-right">{k.work_ss}</td>
                    <td className="p-2 text-right">{k.work_bp}</td>
                    <td className="p-2 text-right">{k.work_grau}</td>
                    <td className="p-2 text-right">{k.work_l}</td>
                    <td className="p-2 text-right">{k.work_wk}</td>
                    <td className="p-2 text-right">{k.work_m}</td>
                    <td className="p-2">{(k.besuchs_daten||[]).map(fmtDE).join(", ")}</td>
                  </tr>
                ))}
                {!kpis.length && (
                  <tr><td className="p-2 opacity-70" colSpan={15}>Keine KPI im Zeitraum.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}