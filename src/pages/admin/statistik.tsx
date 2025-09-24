// src/pages/admin/statistik.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ExportButton from "../../components/ExportButton";
import { getPublicUrl } from "../../lib/storage";

function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10);
}
function fmtDE(iso?: string | null) {
  if (!iso) return "—"; const [y,m,d] = String(iso).split("-"); return `${d}.${m}.${y}`;
}

export default function AdminStatistikPage() {
  const [from, setFrom] = useState(addDaysISO(todayISO(), -30));
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState<string>(""); // "", "geplant", "erledigt"
  const [q, setQ] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [totals, setTotals] = useState<{ sum_hours?: number; sum_ma_hours?: number; sum_schnitt?: number }>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // NEU: Extras-Liste
  const [extras, setExtras] = useState<any[]>([]);
  const [extrasErr, setExtrasErr] = useState<string | null>(null);
  const [extrasBusy, setExtrasBusy] = useState(false);

  async function load() {
    setErr(null);
    setBusy(true);
    try {
      const u = new URLSearchParams();
      if (from) u.set("from", from);
      if (to) u.set("to", to);
      if (status) u.set("status", status);
      if (q.trim()) u.set("q", q.trim());
      const r = await fetch(`/api/admin/statistik/list?${u.toString()}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Laden fehlgeschlagen.");
      setItems(js.items || []);
      setTotals(js.totals || {});
    } catch (e:any) {
      setErr(e?.message || String(e));
      setItems([]);
      setTotals({});
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // NEU: Extras laden
  async function loadExtras() {
    setExtrasErr(null);
    setExtrasBusy(true);
    try {
      const u = new URLSearchParams();
      if (from) u.set("from", from);
      if (to) u.set("to", to);
      const r = await fetch(`/api/admin/statistik/extras?${u.toString()}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Extras laden fehlgeschlagen.");
      setExtras(js.items || []);
    } catch (e: any) {
      setExtrasErr(e?.message || String(e));
      setExtras([]);
    } finally {
      setExtrasBusy(false);
    }
  }
  useEffect(() => { loadExtras(); /* eslint-disable-next-line */ }, [from, to]);

  const sumBox = (
    <div className="rounded border bg-white p-3 text-sm">
      <div>Σ Stunden: <strong>{Number(totals.sum_hours || 0).toFixed(2)} h</strong></div>
      <div>Σ MA-Std.: <strong>{Number(totals.sum_ma_hours || 0).toFixed(2)} h</strong></div>
      <div>Σ Schnittgut: <strong>{Number(totals.sum_schnitt || 0).toFixed(2)} m³</strong></div>
    </div>
  );

  // Export: für Excel flatten wir die wichtigsten Felder
  const exportRows = useMemo(() => {
    return (items || []).map((r:any)=>({
      datum: r.datum,
      time_von: r.time_von,
      time_bis: r.time_bis,
      crew_size: r.crew_size,
      status: r.status,
      baustelle_nummer: Array.isArray(r.baustelle) ? r.baustelle[0]?.nummer : r.baustelle?.nummer,
      baustelle_name: Array.isArray(r.baustelle) ? r.baustelle[0]?.name : r.baustelle?.name,
      kolonne: Array.isArray(r.kolonne) ? r.kolonne[0]?.name : r.kolonne?.name,
      work_rs: r.work_rs ? 1 : 0,
      work_hs: r.work_hs ? 1 : 0,
      work_ss: r.work_ss ? 1 : 0,
      work_bp: r.work_bp ? 1 : 0,
      work_grau: r.work_grau ? 1 : 0,
      work_l: r.work_l ? 1 : 0,
      work_wk: r.work_wk ? 1 : 0,
      work_muell: r.work_muell ? 1 : 0,
      stunden_total: Number(r._calc?.totalHours || 0),
      ma_stunden_total: Number(r._calc?.totalMaHours || 0),
      schnittgut_total_m3: Number(r._calc?.totalSchnitt || 0),
      extras_anzahl: (r.extras || []).length,
      uploads_anzahl: (r.uploads || []).length,
    }));
  }, [items]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin · Statistik</h1>
        <nav className="text-sm flex gap-3">
          <Link href="/">Start</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/einsaetze">Alle Einsätze</Link>
          <Link href="/baustellen">Baustellen</Link>
          <Link href="/admin/mitarbeiter">Mitarbeiter</Link>
        </nav>
      </header>

      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}

      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Filter</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">
            <span className="text-sm">Von</span>
            <input type="date" className="border rounded px-2 py-1" value={from} onChange={e=>setFrom(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Bis</span>
            <input type="date" className="border rounded px-2 py-1" value={to} onChange={e=>setTo(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Status</span>
            <select className="border rounded px-2 py-1" value={status} onChange={e=>setStatus(e.target.value)}>
              <option value="">– alle –</option>
              <option value="geplant">geplant</option>
              <option value="erledigt">erledigt</option>
            </select>
          </label>
          <label className="grid gap-1 flex-1 min-w-[220px]">
            <span className="text-sm">Suche (Baustelle/Nummer)</span>
            <input className="border rounded px-2 py-1" value={q} onChange={e=>setQ(e.target.value)} placeholder="z. B. 123 · Musterstraße" />
          </label>
          <button className="border rounded px-3 py-1" onClick={load} disabled={busy}>{busy ? "Lädt…" : "Aktualisieren"}</button>
          <button className="border rounded px-3 py-1" onClick={loadExtras} disabled={extrasBusy}>{extrasBusy ? "Lädt…" : "Extras aktualisieren"}</button>
          <ExportButton
            rows={exportRows}
            filename={`statistik_${from}_bis_${to}.xlsx`}
            sheetName="Statistik"
            label="Export als Excel"
          />
        </div>
      </section>

      <section className="grid md:grid-cols-3 gap-3">
        {sumBox}
      </section>

      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Einträge</h2>
        {!items.length ? (
          <div className="text-sm opacity-70">Keine Daten im Zeitraum.</div>
        ) : (
          <ul className="space-y-3">
            {items.map((r:any)=> {
              const b = Array.isArray(r.baustelle) ? r.baustelle[0] : r.baustelle;
              const k = Array.isArray(r.kolonne) ? r.kolonne[0] : r.kolonne;
              const uploads = r.uploads || [];
              const extrasRow = r.extras || [];
              return (
                <li key={r.id} className="p-3 rounded border bg-white">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm">
                      <div className="font-medium">
                        {b?.nummer ? `${b.nummer} · ` : ""}{b?.name || "—"}
                      </div>
                      <div className="text-xs opacity-80">
                        {fmtDE(r.datum)} {r.time_von ?? ""}–{r.time_bis ?? ""} ·
                        Kolonne {k?.name ?? "—"} · Crew {r.crew_size ?? "—"} ·{" "}
                        {Number(r._calc?.totalHours || 0).toFixed(2)} h ·{" "}
                        {Number(r._calc?.totalMaHours || 0).toFixed(2)} MA-Std ·{" "}
                        {Number(r._calc?.totalSchnitt || 0).toFixed(2)} m³
                        {" · Status: "}{r.status}
                      </div>

                      {/* Zusatzarbeiten (wenn per list.ts befüllt) */}
                      {extrasRow.length > 0 && (
                        <div className="mt-2">
                          <div className="text-xs font-semibold">Zusatzarbeiten ({extrasRow.length}):</div>
                          <ul className="mt-1 grid gap-1">
                            {extrasRow.map((x:any)=>(
                              <li key={x.id} className="text-xs opacity-90">
                                {fmtDE(x.datum)} {x.time_von ?? ""}–{x.time_bis ?? ""} ·{" "}
                                {x.qty_m3 != null ? `${Number(x.qty_m3).toFixed(2)} m³ · ` : ""}{x.title || "—"}
                                {x.note ? ` · ${x.note}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Upload Thumbs */}
                    <div className="flex flex-wrap gap-2">
                      {uploads.map((u:any)=>(
                        <img key={u.id} src={getPublicUrl(u.storage_key)} alt="" className="h-12 w-12 object-cover rounded border" />
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* NEU: Extras live Übersicht aus eigener API */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Zusätzliche Arbeiten (live)</h2>
        {extrasErr && <div className="text-sm p-2 rounded border bg-red-50">{extrasErr}</div>}
        {!extras.length ? (
          <div className="text-sm opacity-70">Keine Extras im Zeitraum.</div>
        ) : (
          <ul className="space-y-2">
            {extras.map((x:any)=>(
              <li key={x.id} className="p-2 rounded border bg-white text-sm">
                <div className="font-medium">
                  {(x.baustelle?.nummer? `${x.baustelle.nummer} · `:"")}{x.baustelle?.name||"—"}
                </div>
                <div className="text-xs opacity-80">
                  {fmtDE(x.datum)} {x.time_von??""}{(x.time_von||x.time_bis)?"–":""}{x.time_bis??""}
                  {" · Entsorgung: "}{Number(x.qty_m3||0).toFixed(2)} m³
                </div>
                {x.note && <div className="text-xs mt-1">Notiz: {x.note}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
