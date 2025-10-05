// src/pages/admin/zeiten.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabaseBrowser";

type Row = {
  id: string;
  datum: string;
  baustelle_id: string;
  persons?: number | null;
  dauer_hours?: number | null;
  entsorgung_m3?: number | null;
  baustelle?: { id: string; nummer?: string | null; name?: string | null } | null;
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
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export default function AdminZeitenHeute() {
  const sb = useMemo(() => supabase(), []);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [agg, setAgg] = useState<Agg[]>([]);

  async function load() {
    try {
      setErr(null);
      setLoading(true);

      // Alle Arbeitszeit-EintrÃ¤ge HEUTE, inkl. Relation zur Baustelle
      const { data, error } = await sb
        .from("einsatz_arbeitszeit")
        .select(
          `
          id,
          datum,
          baustelle_id,
          persons,
          dauer_hours,
          entsorgung_m3,
          baustelle:baustelle_id ( id, nummer, name )
        `
        )
        .eq("datum", todayISO());

      if (error) throw error;

      // Normalisiere baustelle: Array -> erstes Objekt (oder null)
      const list: Row[] = (data ?? []).map((d: any) => ({
        ...d,
        baustelle: Array.isArray(d?.baustelle)
          ? (d.baustelle[0] ?? null)
          : (d?.baustelle ?? null),
      }));
      setRows(list);

      // Aggregation je Baustelle
      const map = new Map<string, Agg>();
      for (const r of list) {
        const k = r.baustelle_id;
        const cur = map.get(k) || {
          baustelle_id: k,
          nummer: r.baustelle?.nummer ?? null,
          name: r.baustelle?.name ?? null,
          zeit_h: 0,
          personen: 0,
          m3: 0,
          count: 0,
        };
        cur.zeit_h += Number(r.dauer_hours ?? 0);
        cur.personen += Number(r.persons ?? 0);
        cur.m3 += Number(r.entsorgung_m3 ?? 0);
        cur.count += 1;
        map.set(k, cur);
      }

      const a = [...map.values()].sort((A, B) => B.zeit_h - A.zeit_h);
      setAgg(a);
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();

    // Echtzeit-Refresh, falls heute EintrÃ¤ge reinkommen/Ã¤ndern
    const ch = sb
      .channel("rt-einsatz-arbeitszeit-heute")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "einsatz_arbeitszeit" },
        (payload: any) => {
          const d = (payload?.new?.datum ?? payload?.old?.datum) as string | undefined;
          if (d === todayISO()) {
            clearTimeout((load as any).__t);
            (load as any).__t = setTimeout(load, 250);
          }
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(ch);
      clearTimeout((load as any).__t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Statistik Â· Heute</h1>
        <nav className="text-sm flex gap-3">
          <Link className="underline" href="/">Start</Link>
          <Link className="underline" href="/baustellen">Baustellen</Link>
          <Link className="underline" href="/einsaetze">EinsÃ¤tze</Link>
          <Link className="underline" href="/einsaetzeMA">EinsÃ¤tze (MA)</Link>
        </nav>
      </header>

      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div className="font-semibold">
            Erfasste Arbeitszeiten pro Baustelle ({todayISO()})
          </div>
          <button
            className="text-sm border rounded px-3 py-1 hover:bg-black/5"
            onClick={() => load()}
            disabled={loading}
          >
            {loading ? "Aktualisiereâ€¦" : "Aktualisieren"}
          </button>
        </div>

        {err && (
          <div className="p-4 text-sm text-red-700">
            Fehler: {err}
          </div>
        )}

        {!err && loading && (
          <div className="p-4 text-sm">Ladeâ€¦</div>
        )}

        {!err && !loading && agg.length === 0 && (
          <div className="p-4 text-sm opacity-70">
            Heute wurden noch keine Arbeitszeiten erfasst.
          </div>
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
                {agg.map((r) => (
                  <tr key={r.baustelle_id} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-medium">
                        {r.nummer ? `${r.nummer} Â· ` : ""}
                        {r.name ?? "â€”"}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {r.zeit_h.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {r.personen}
                    </td>
                    <td className="px-3 py-2 text-right font-mono">
                      {r.m3.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono opacity-70">
                      {r.count}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {(() => {
                  const sumZeit = agg.reduce((s, x) => s + x.zeit_h, 0);
                  const sumPers = agg.reduce((s, x) => s + x.personen, 0);
                  const sumM3 = agg.reduce((s, x) => s + x.m3, 0);
                  const sumCount = agg.reduce((s, x) => s + x.count, 0);
                  return (
                    <tr className="border-t bg-black/5 font-semibold">
                      <td className="px-3 py-2 text-right">Summe</td>
                      <td className="px-3 py-2 text-right font-mono">{sumZeit.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumPers}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumM3.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-mono">{sumCount}</td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Rohdaten-Check (optional klein) */}
      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b font-semibold">Rohdaten (heute)</div>
        {rows.length === 0 ? (
          <div className="p-4 text-sm opacity-70">Keine EintrÃ¤ge.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-black/5">
                  <th className="text-left px-2 py-2">Baustelle</th>
                  <th className="text-left px-2 py-2">Datum</th>
                  <th className="text-right px-2 py-2">h</th>
                  <th className="text-right px-2 py-2">Pers.</th>
                  <th className="text-right px-2 py-2">mÂ³</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="px-2 py-2">
                      {(r.baustelle?.nummer ? `${r.baustelle.nummer} Â· ` : "") +
                        (r.baustelle?.name ?? "â€”")}
                    </td>
                    <td className="px-2 py-2">{r.datum}</td>
                    <td className="px-2 py-2 text-right font-mono">
                      {Number(r.dauer_hours ?? 0).toFixed(2)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono">
                      {Number(r.persons ?? 0)}
                    </td>
                    <td className="px-2 py-2 text-right font-mono">
                      {Number(r.entsorgung_m3 ?? 0).toFixed(2)}
                    </td>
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
