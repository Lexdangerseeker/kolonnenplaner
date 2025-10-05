// src/pages/admin/zeiten_monat.tsx
import type { GetServerSideProps } from "next";
import React, { useEffect, useMemo, useState } from "react";

export const getServerSideProps: GetServerSideProps = async () => {
  return { props: {} }; // SSR erzwingen, kein Prerender-Crash
};

type DayRow = { datum: string; wtag: number; feiertag: boolean; soll: number; ist: number };
type Item = {
  ma: { id: string; name: string };
  monat: string;
  soll: number;
  ist: number;
  delta: number;
  tage: DayRow[];
};

function currentMonthYM() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function ymToLabel(ym: string) {
  const [y, m] = ym.split("-").map((n) => parseInt(n, 10));
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function AdminZeitenMonatPage() {
  const [ym, setYm] = useState<string>(currentMonthYM());
  const [data, setData] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const totals = useMemo(() => {
    const soll = data.reduce((s, it) => s + it.soll, 0);
    const ist = data.reduce((s, it) => s + it.ist, 0);
    const delta = ist - soll;
    return {
      soll: Math.round(soll * 100) / 100,
      ist: Math.round(ist * 100) / 100,
      delta: Math.round(delta * 100) / 100,
    };
  }, [data]);

  async function load() {
    setLoading(true);
    setErr(null);
    try {
      const r = await fetch(`/api/admin/zeiten/monatsuebersicht?month=${encodeURIComponent(ym)}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Laden");
      setData((js.items || []) as Item[]);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setData([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ym]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl font-bold">Monatsübersicht – Arbeitszeiten</h1>
        <div className="flex items-center gap-2">
          <input className="border rounded px-2 py-1" type="month" value={ym} onChange={(e) => setYm(e.target.value)} />
          <button className="border rounded px-3 py-1" onClick={load} disabled={loading}>
            {loading ? "Laden…" : "Aktualisieren"}
          </button>
        </div>
      </div>

      <div className="text-sm opacity-70">Zeitraum: {ymToLabel(ym)}</div>

      {err && <div className="p-2 text-sm rounded border bg-red-50">{err}</div>}

      <section className="rounded-xl border overflow-hidden">
        <div className="grid grid-cols-4 gap-0 bg-gray-50 p-2 text-sm font-semibold">
          <div>Mitarbeiter</div>
          <div className="text-right">Soll (h)</div>
          <div className="text-right">Ist (h)</div>
          <div className="text-right pr-1">Δ (h)</div>
        </div>
        <ul className="divide-y">
          {data.map((it) => {
            const key = it.ma.id;
            const isOpen = !!expanded[key];
            return (
              <li key={key} className="p-2">
                <div
                  className="grid grid-cols-4 items-center gap-2 cursor-pointer"
                  onClick={() => setExpanded((s) => ({ ...s, [key]: !s[key] }))}
                  title="Details ein-/ausklappen"
                >
                  <div className="font-medium">{it.ma.name}</div>
                  <div className="text-right tabular-nums">{it.soll.toFixed(2)}</div>
                  <div className="text-right tabular-nums">{it.ist.toFixed(2)}</div>
                  <div className={`text-right tabular-nums pr-1 ${it.delta >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {it.delta.toFixed(2)}
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-2 rounded-lg border bg-white">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="text-left px-2 py-1">Datum</th>
                          <th className="text-left px-2 py-1">Tag</th>
                          <th className="text-right px-2 py-1">Soll</th>
                          <th className="text-right px-2 py-1">Ist</th>
                          <th className="text-left px-2 py-1">Hinweis</th>
                        </tr>
                      </thead>
                      <tbody>
                        {it.tage.map((d) => {
                          const wtag = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.wtag] || "";
                          return (
                            <tr key={d.datum} className="border-t">
                              <td className="px-2 py-1 tabular-nums">{d.datum}</td>
                              <td className="px-2 py-1">{wtag}{d.feiertag ? " (Feiertag)" : ""}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{d.soll.toFixed(2)}</td>
                              <td className="px-2 py-1 text-right tabular-nums">{d.ist.toFixed(2)}</td>
                              <td className="px-2 py-1">{d.feiertag ? "Soll gutgeschrieben" : ""}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t font-semibold">
                          <td className="px-2 py-1" colSpan={2}>Summe</td>
                          <td className="px-2 py-1 text-right tabular-nums">{it.soll.toFixed(2)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{it.ist.toFixed(2)}</td>
                          <td className="px-2 py-1"></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {!data.length && !err && <div className="p-3 text-sm opacity-70">Keine Daten gefunden.</div>}
      </section>

      <div className="text-sm mt-2">
        Gesamt: Soll <strong>{totals.soll.toFixed(2)} h</strong> · Ist <strong>{totals.ist.toFixed(2)} h</strong> · Δ{" "}
        <strong className={totals.delta >= 0 ? "text-emerald-700" : "text-red-700"}>
          {totals.delta.toFixed(2)} h
        </strong>
      </div>
    </main>
  );
}
