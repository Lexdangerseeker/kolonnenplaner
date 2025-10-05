import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";

type TagRec = { datum: string; wtag: number; feiertag: boolean; soll: number; ist: number };
type Item = {
  id?: string; ma_id?: string; nachname?: string; vorname?: string;
  soll?: number; ist?: number; delta?: number; tage?: TagRec[];
};
type ApiResp = { month: string; from: string; to: string; items?: Item[] };

function ymNow(): string { return new Date().toISOString().slice(0,7); }
function safeArray<T>(x: T[] | null | undefined): T[] { return Array.isArray(x) ? x.filter(Boolean) : []; }
function two(n: number | undefined | null): string { const v = Number(n || 0); return v.toFixed(2).replace(".", ","); }
function wtagName(w: number) { return ["So","Mo","Di","Mi","Do","Fr","Sa"][w] ?? String(w); }

export default function AdminZeitenMonatPage() {
  const router = useRouter();
  const qMonth = typeof router.query?.month === "string" && /^\d{4}-\d{2}$/.test(router.query.month) ? router.query.month : ymNow();

  const [month, setMonth] = useState<string>(qMonth);
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string | null>(null);

  async function load(m: string) {
    setLoading(true); setErr(null);
    try {
      const res = await fetch(`/api/admin/zeiten/monatsuebersicht?month=${encodeURIComponent(m)}&t=${Date.now()}`, {
        cache: "no-store", headers: { "cache-control": "no-cache" },
      });
      const json: ApiResp = await res.json().catch(() => ({ month: m, from: "", to: "", items: [] }));
      if (!res.ok) throw new Error((json as any)?.error || `HTTP ${res.status}`);
      const items = safeArray(json.items).map((row, i) => ({
        ...row,
        id: row?.id || row?.ma_id || `row-${i}`,
        tage: safeArray(row?.tage),
      }));
      setData({ ...json, items });
      if (router?.replace) router.replace({ pathname: router.pathname, query: { ...router.query, month: m } }, undefined, { shallow: true });
    } catch (e: any) {
      setErr(e?.message || String(e));
      setData({ month: m, from: "", to: "", items: [] });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(month); /* eslint-disable-next-line */ }, []);

  const items = useMemo(() => safeArray(data?.items), [data]);
  const totals = useMemo(() => {
    let soll = 0, ist = 0; for (const r of items) { soll += Number(r.soll||0); ist += Number(r.ist||0); }
    return { soll, ist, delta: ist - soll };
  }, [items]);

  return (
    <main className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Monatsübersicht</h1>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm flex items-center gap-2">
          Monat:
          <input type="month" className="border rounded px-2 py-1" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <button className="border rounded px-3 py-1" onClick={() => load(month)} disabled={loading}>
          {loading ? "Laden…" : "Aktualisieren"}
        </button>
        <Link href="/admin" className="ml-auto underline opacity-75">Zurück zur Admin-Startseite</Link>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}

      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm flex gap-4 flex-wrap">
          <div><span className="opacity-70">Zeitraum:</span> <strong>{data?.from || "—"} bis {data?.to || "—"}</strong></div>
          <div className="ml-auto space-x-6">
            <span>Gesamt Soll: <strong>{two(totals.soll)} h</strong></span>
            <span>Gesamt Ist: <strong>{two(totals.ist)} h</strong></span>
            <span>Δ: <strong>{two(totals.delta)} h</strong></span>
          </div>
        </div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Mitarbeiter</th>
                <th className="text-right px-3 py-2">Soll (h)</th>
                <th className="text-right px-3 py-2">Ist (h)</th>
                <th className="text-right px-3 py-2">Δ (h)</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row, i) => (
                <tr key={row.id || row.ma_id || `r-${i}`} className="border-t">
                  <td className="px-3 py-2 whitespace-nowrap">{(row.nachname || "—")}{row.vorname ? `, ${row.vorname}` : ""}</td>
                  <td className="px-3 py-2 text-right">{two(row.soll)}</td>
                  <td className="px-3 py-2 text-right">{two(row.ist)}</td>
                  <td className="px-3 py-2 text-right">{two((Number(row.ist||0) - Number(row.soll||0)))}</td>
                </tr>
              ))}
              {!items.length && !loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={4}>Keine Daten.</td></tr>}
              {loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={4}>Lade…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {items.map((row, i) => (
        <section key={(row.id || row.ma_id || `d-${i}`) + "-tage"} className="border rounded-xl bg-white p-3">
          <h3 className="font-semibold text-sm mb-2">{(row.nachname || "—")}{row.vorname ? `, ${row.vorname}` : ""} – Tage</h3>
          <div className="overflow-auto">
            <table className="min-w-full text-xs border-t">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left px-2 py-1">Datum</th>
                  <th className="text-left px-2 py-1">Tag</th>
                  <th className="text-left px-2 py-1">Hinweis</th>
                  <th className="text-right px-2 py-1">Soll</th>
                  <th className="text-right px-2 py-1">Ist</th>
                </tr>
              </thead>
              <tbody>
                {safeArray(row.tage).map((t, j) => (
                  <tr key={`${row.id || row.ma_id || `r-${i}`}-t-${t?.datum || j}`} className="border-t">
                    <td className="px-2 py-1">{t?.datum || "—"}</td>
                    <td className="px-2 py-1">{typeof t?.wtag === "number" ? wtagName(t.wtag) : "—"}</td>
                    <td className="px-2 py-1">{t?.feiertag ? "Feiertag" : ""}</td>
                    <td className="px-2 py-1 text-right">{two(t?.soll)}</td>
                    <td className="px-2 py-1 text-right">{two(t?.ist)}</td>
                  </tr>
                ))}
                {!safeArray(row.tage).length && <tr><td className="px-2 py-2 text-center opacity-70" colSpan={5}>Keine Tagesdaten.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </main>
  );
}
