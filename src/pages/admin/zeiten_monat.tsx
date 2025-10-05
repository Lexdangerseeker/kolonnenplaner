import React, { useEffect, useMemo, useState } from "react";

type TagRec = { datum: string; wtag: number; feiertag?: boolean; soll?: number; ist?: number };
type Item = {
  id?: string; ma_id?: string; nachname?: string; vorname?: string;
  soll?: number; ist?: number; delta?: number; tage?: TagRec[]; minijob?: boolean;
};
type ApiResp = { month: string; from: string; to: string; items?: Item[] };

function safeArray<T>(x: T[] | null | undefined): T[] { return Array.isArray(x) ? x.filter(Boolean) : []; }
function two(n: number | undefined | null): string { const v = Number(n || 0); return v.toFixed(2).replace(".", ","); }
function wtagName(w: number) { return ["So","Mo","Di","Mi","Do","Fr","Sa"][w] ?? String(w); }
function ymNow(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`; }

export default function AdminZeitenMonatPage() {
  const [month, setMonth] = useState<string>(ymNow());
  const [data, setData] = useState<ApiResp | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // --- Einklappen: offene Zeilen pro Mitarbeiter ---
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  function toggleOpen(id?: string) {
    if (!id) return;
    setOpenIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  // --- Minijobber speichern (Feiertage nicht automatisch) ---
  async function setMinijob(maId: string | undefined, val: boolean) {
    try {
      if (!maId) return;
      const r = await fetch("/api/admin/mitarbeiter/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: maId, minijob: val })
      });
      if (!r.ok) throw new Error(await r.text() || "Fehler beim Speichern");
      // Nach Speichern neu laden, damit Summen/Feiertage direkt stimmen
      if (typeof window !== "undefined") window.location.reload();
    } catch (e:any) { alert(e?.message || String(e)); }
  }

  // --- Export (Excel/CSV): ;-getrennt, deutsches Dezimal-Komma, \r\n ---
  function exportExcel(items: Item[], monthStr: string) {
    try {
      const rows: string[] = [];
      const esc = (s:any) => `"${String(s ?? "").replace(/"/g, '""')}"`;
      rows.push(["Mitarbeiter","Datum","Tag","Feiertag","Soll (h)","Ist (h)","Î” (h)"].join(";"));
      const WT = ["So","Mo","Di","Mi","Do","Fr","Sa"];
      for (const it of (items || [])) {
        const name = `${it?.nachname ?? ""}${it?.vorname ? ", " + it.vorname : ""}`;
        const tage = Array.isArray(it?.tage) ? it.tage : [];
        for (const t of tage) {
          const soll = Number(t?.soll || 0);
          const ist  = Number(t?.ist  || 0);
          const delta = ist - soll;
          rows.push([
            esc(name),
            esc(t?.datum ?? ""),
            esc(typeof t?.wtag === "number" ? WT[t.wtag] : ""),
            esc(t?.feiertag ? "ja" : "nein"),
            esc(soll.toFixed(2).replace(".", ",")),
            esc(ist.toFixed(2).replace(".", ",")),
            esc(delta.toFixed(2).replace(".", ",")),
          ].join(";"));
        }
      }
      const csv = rows.join("\r\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url  = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `MonatsÃ¼bersicht_${monthStr}.csv`;
      document.body.appendChild(a);
      a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e:any) { alert(e?.message || String(e)); }
  }

  async function load(m: string) {
    setLoading(true); setErr(null);
    try {
      const res = await fetch(`/api/admin/zeiten/monatsuebersicht?month=${encodeURIComponent(m)}&t=${Date.now()}`, { cache: "no-store" });
      const json: ApiResp = await res.json().catch(() => ({ month: m, from: "", to: "", items: [] }));
      if (!res.ok) throw new Error((json as any)?.error || `HTTP ${res.status}`);
      const items = safeArray(json.items).map((row, i) => ({
        ...row,
        id: row?.id || row?.ma_id || `row-${i}`,
        tage: safeArray(row?.tage),
      }));
      setData({ ...json, items });
    } catch (e:any) {
      setErr(e?.message || String(e));
      setData({ month: m, from: "", to: "", items: [] });
    } finally { setLoading(false); }
  }

  useEffect(() => { load(month); }, [month]);

  const items = useMemo(() => safeArray(data?.items), [data]);
  const totals = useMemo(() => {
    let soll = 0, ist = 0;
    for (const r of items) { soll += Number(r.soll||0); ist += Number(r.ist||0); }
    return { soll, ist, delta: ist - soll };
  }, [items]);

  return (
    <main className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">MonatsÃ¼bersicht</h1>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm flex items-center gap-2">
          Monat:
          <input type="month" className="border rounded px-2 py-1" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <button className="border rounded px-3 py-1" onClick={() => load(month)} disabled={loading}>
          {loading ? "Ladenâ€¦" : "Aktualisieren"}
        </button>
        <button className="border rounded px-3 py-1" onClick={() => exportExcel(items, month)}>
          Export (Excel)
        </button>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}

      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm flex gap-4 flex-wrap">
          <div><span className="opacity-70">Zeitraum:</span> <strong>{data?.from || "â€”"} bis {data?.to || "â€”"}</strong></div>
          <div className="ml-auto space-x-6">
            <span>Gesamt Soll: <strong>{two(totals.soll)} h</strong></span>
            <span>Gesamt Ist: <strong>{two(totals.ist)} h</strong></span>
            <span>Î”: <strong>{two(totals.delta)} h</strong></span>
          </div>
        </div>

        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Mitarbeiter</th>
                <th className="text-right px-3 py-2">Soll (h)</th>
                <th className="text-right px-3 py-2">Ist (h)</th>
                <th className="text-right px-3 py-2">Î” (h)</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row, i) => {
                const id = String(row.id || row.ma_id || `r-${i}`);
                const open = openIds.has(id);
                const delta = Number(row.ist||0) - Number(row.soll||0);
                return (
                  <React.Fragment key={id}>
                    <tr className={`border-t ${open ? "bg-gray-50" : ""}`}>
                      <td
                        className="px-3 py-2 whitespace-nowrap cursor-pointer select-none"
                        onClick={() => toggleOpen(id)}
                        title="Auf-/Zuklappen"
                      >
                        {(row.nachname || "â€”")}{row.vorname ? `, ${row.vorname}` : ""}{" "}
                        <span className="text-xs opacity-60">{open ? "â–¼" : "â–¶"}</span>
                      </td>
                      <td className="px-3 py-2 text-right">{two(row.soll)}</td>
                      <td className="px-3 py-2 text-right">{two(row.ist)}</td>
                      <td className="px-3 py-2 text-right">{two(delta)}</td>
                    </tr>

                    {open && (
                      <tr className="border-b">
                        <td className="px-2 py-2" colSpan={4}>
                          <div className="flex items-center justify-between mb-2">
                            <div className="font-semibold text-sm">Tage im Monat</div>
                            <label className="text-xs flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={!!row.minijob}
                                onChange={(e)=>setMinijob(row.id || row.ma_id, e.target.checked)}
                              />
                              Minijobber? (Feiertage nicht automatisch)
                            </label>
                          </div>

                          <div className="overflow-auto">
                            <table className="min-w-full text-xs border">
                              <thead className="bg-gray-50">
                                <tr className="border-b">
                                  <th className="text-left px-2 py-1">Datum</th>
                                  <th className="text-left px-2 py-1">Tag</th>
                                  <th className="text-left px-2 py-1">Feiertag</th>
                                  <th className="text-right px-2 py-1">Soll (h)</th>
                                  <th className="text-right px-2 py-1">Ist (h)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(row.tage || []).map((t:any, j:number) => (
                                  <tr key={`${id}-${t?.datum || j}`} className="border-t">
                                    <td className="px-2 py-1">{t?.datum ?? ""}</td>
                                    <td className="px-2 py-1">{typeof t?.wtag === "number" ? wtagName(t.wtag) : ""}</td>
                                    <td className="px-2 py-1">{t?.feiertag ? "Feiertag" : ""}</td>
                                    <td className="px-2 py-1 text-right">{Number(t?.soll || 0).toFixed(2).replace(".", ",")}</td>
                                    <td className="px-2 py-1 text-right">{Number(t?.ist  || 0).toFixed(2).replace(".", ",")}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {!items.length && !loading && (
                <tr><td className="px-3 py-3 text-center opacity-70" colSpan={4}>Keine Daten.</td></tr>
              )}
              {loading && (
                <tr><td className="px-3 py-3 text-center opacity-70" colSpan={4}>Ladeâ€¦</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}