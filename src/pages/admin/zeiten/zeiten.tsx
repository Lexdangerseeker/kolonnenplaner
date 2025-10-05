import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseBrowser";

type Row = {
  id: string;
  datum: string;
  baustelle_id: string;
  dauer_hours?: number | null;
  crew_size?: number | null;
  schnittgut_sum_m3?: number | null;   // falls vorhanden
  entsorgung_m3?: number | null;       // falls vorhanden
};

type Agg = {
  baustelle_id: string;
  nummer?: string | null;
  name?: string | null;
  zeit_h: number;
  personen: number;
  m3: number;
  count: number;
};

function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}

export default function HeuteZeiten() {
  const sb = useMemo(() => supabase(), []);
  const [err, setErr] = useState<string|null>(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [agg, setAgg] = useState<Agg[]>([]);

  async function load() {
    setErr(null); setLoading(true);
    try {
      // Schritt 1: EinsÃ¤tze HEUTE holen (ohne FK Join)
      const { data: einsaetze, error } = await sb
        .from("einsatz")
        .select("id, datum, baustelle_id, dauer_hours, crew_size, schnittgut_sum_m3, entsorgung_m3")
        .eq("datum", todayISO())
        .eq("status", "erledigt");
      if (error) throw error;

      const list: Row[] = (einsaetze || []).map((r:any) => ({
        id: String(r.id),
        datum: String(r.datum),
        baustelle_id: String(r.baustelle_id),
        dauer_hours: r.dauer_hours ?? null,
        crew_size: r.crew_size ?? null,
        schnittgut_sum_m3: r.schnittgut_sum_m3 ?? null,
        entsorgung_m3: r.entsorgung_m3 ?? null,
      }));

      setRows(list);

      if (list.length === 0) { setAgg([]); return; }

      // Schritt 2: zugehÃ¶rige Baustellen in EINEM Call laden
      const ids = [...new Set(list.map(r => r.baustelle_id))];
      const { data: baustellen, error: bErr } = await sb
        .from("baustelle")
        .select("id, nummer, name")
        .in("id", ids);
      if (bErr) throw bErr;
      const bmap = new Map<string,{id:string, nummer?:string|null, name?:string|null}>();
      (baustellen||[]).forEach((b:any) => bmap.set(String(b.id), b));

      // Schritt 3: Aggregation
      const amap = new Map<string, Agg>();
      for (const r of list) {
        const k = r.baustelle_id;
        const b = bmap.get(k);
        const cur = amap.get(k) || {
          baustelle_id: k,
          nummer: b?.nummer ?? null,
          name: b?.name ?? null,
          zeit_h: 0, personen: 0, m3: 0, count: 0,
        };
        cur.zeit_h += Number(r.dauer_hours || 0);
        cur.personen += Number(r.crew_size || 0);
        const m3 = Number(r.schnittgut_sum_m3 || r.entsorgung_m3 || 0);
        cur.m3 += isFinite(m3) ? m3 : 0;
        cur.count += 1;
        amap.set(k, cur);
      }

      const a = [...amap.values()].sort((A,B) => B.zeit_h - A.zeit_h);
      setAgg(a);
    } catch (e:any) {
      setErr(e?.message || String(e));
      setRows([]); setAgg([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-line */ }, [sb]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Statistik Â· Heute</h1>
        <nav className="text-sm flex gap-3">
          <Link className="underline" href="/">Start</Link>
          <Link className="underline" href="/admin/baustellen">Baustellen</Link>
          <Link className="underline" href="/einsaetze">EinsÃ¤tze</Link>
          <Link className="underline" href="/einsaetzeMH">EinsÃ¤tze (MA)</Link>
        </nav>
      </header>

      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div className="font-semibold">Erfasste Arbeitszeiten pro Baustelle ({todayISO()})</div>
          <button className="text-sm border rounded px-3 py-1 hover:bg-black/5" onClick={load} disabled={loading}>
            {loading ? "Aktualisiereâ€¦" : "Aktualisieren"}
          </button>
        </div>

        {err && <div className="p-4 text-sm text-red-700">Fehler: {err}</div>}
        {!err && loading && <div className="p-4 text-sm">Ladeâ€¦</div>}
        {!err && !loading && agg.length === 0 && (
          <div className="p-4 text-sm opacity-70">Heute wurden noch keine Arbeitszeiten erfasst.</div>
        )}

        {!err && !loading && agg.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-black/5">
                  <th className="text-left px-3 py-2">Baustelle</th>
                  <th className="text-right px-3 py-2">Zeit gesamt (h)</th>
                  <th className="text-right px-3 py-2">Personen gesamt</th>
                  <th className="text-right px-3 py-2">Schnittgut (mÂ³)</th>
                  <th className="text-right px-3 py-2 opacity-70"># EintrÃ¤ge</th>
                </tr>
              </thead>
              <tbody>
                {agg.map(r => (
                  <tr key={r.baustelle_id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-medium">
                        {(r.nummer ? `${r.nummer} Â· ` : "") + (r.name ?? "â€”")}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{r.zeit_h.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.personen}</td>
                    <td className="px-3 py-2 text-right font-mono">{r.m3.toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono opacity-70">{r.count}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {(() => {
                  const sumZeit = agg.reduce((s, x) => s + x.zeit_h, 0);
                  const sumPers = agg.reduce((s, x) => s + x.personen, 0);
                  const sumM3   = agg.reduce((s, x) => s + x.m3, 0);
                  const sumCnt  = agg.reduce((s, x) => s + x.count, 0);
                  return (
                    <tr className="border-t bg-black/5 font-semibold">
                      <td className="px-3 py-2 text-right">Summe</td>
                      <td className="px-3 py-2 text-right font-mono">{sumZeit.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumPers}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumM3.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumCnt}</td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Rohdaten */}
      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b font-semibold">Rohdaten (heute)</div>
        {rows.length === 0 ? (
          <div className="p-4 text-sm opacity-70">Keine EintrÃ¤ge.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-black/5">
                  <th className="text-left px-2 py-2">Baustelle ID</th>
                  <th className="text-left px-2 py-2">Datum</th>
                  <th className="text-right px-2 py-2">h</th>
                  <th className="text-right px-2 py-2">Crew</th>
                  <th className="text-right px-2 py-2">mÂ³</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="px-2 py-2">{r.baustelle_id}</td>
                    <td className="px-2 py-2">{r.datum}</td>
                    <td className="px-2 py-2 text-right font-mono">{Number(r.dauer_hours||0).toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono">{Number(r.crew_size||0)}</td>
                    <td className="px-2 py-2 text-right font-mono">{Number(r.schnittgut_sum_m3||r.entsorgung_m3||0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
