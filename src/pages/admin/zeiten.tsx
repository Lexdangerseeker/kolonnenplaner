// src/pages/admin/zeiten.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Item = {
  id: string;
  datum: string;
  time_von: string;
  time_bis: string;
  pause_min: number;
  crew_size: number;
  schnittgut_m3?: number | null;
  hours: number;
  ma_sum_hours: number;
  mitarbeiter_namen?: string[] | null;
  note?: string | null;
  created_at: string;
  einsatz_id?: string | null;
  baustelle?: { id: string; nummer?: string | null; name?: string | null } | null;
};

export default function AdminZeiten() {
  const [from, setFrom] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0,10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0,10));
  const [baustelleId, setBaustelleId] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [totals, setTotals] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);
  const [baus, setBaus] = useState<{id:string; name:string; nummer?: string | null}[]>([]);

  useEffect(() => {
    (async ()=>{
      // Baustellen für Filter
      const r = await fetch("/api/admin/zeiten/list?from=&to=");
      if (!r.ok) {
        const m = await r.json().catch(()=>({}));
        setErr(m?.error || "Laden fehlgeschlagen");
        return;
      }
      const js = await r.json();
      const uniq = new Map<string,{id:string;name:string;nummer?:string|null}>();
      (js.items || []).forEach((it:Item)=>{
        const id = it.baustelle?.id;
        if (id && !uniq.has(id)) uniq.set(id, { id, name: it.baustelle?.name || "—", nummer: it.baustelle?.nummer ?? null });
      });
      setBaus([...uniq.values()].sort((a,b)=> (a.nummer||"").localeCompare(b.nummer||"") || (a.name||"").localeCompare(b.name||"")));
    })();
  },[]);

  async function load() {
    setErr(null);
    const q = new URLSearchParams();
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    if (baustelleId) q.set("baustelle_id", baustelleId);
    const r = await fetch(`/api/admin/zeiten/list?${q.toString()}`);
    const js = await r.json();
    if (!r.ok) { setErr(js?.error || "Fehler beim Laden"); return; }
    setItems(js.items || []);
    setTotals(js.totals || {});
  }
  useEffect(()=>{ load(); /* eslint-disable-next-line */ }, [from, to, baustelleId]);

  const groups = useMemo(()=>{
    const g = new Map<string, Item[]>();
    for (const it of items) {
      const key = it.baustelle?.id || "—";
      const arr = g.get(key) || [];
      arr.push(it);
      g.set(key, arr);
    }
    return g;
  }, [items]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Baustellen-Zeiten</h1>
        <nav className="text-sm flex gap-3">
          <Link href="/">Start</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/einsaetze">Alle Einsätze</Link>
        </nav>
      </header>

      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}

      <section className="rounded-xl border p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1">
            <span className="text-sm">Von</span>
            <input className="border rounded px-2 py-1" type="date" value={from} onChange={e=>setFrom(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Bis</span>
            <input className="border rounded px-2 py-1" type="date" value={to} onChange={e=>setTo(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Baustelle</span>
            <select className="border rounded px-2 py-1" value={baustelleId} onChange={e=>setBaustelleId(e.target.value)}>
              <option value="">– alle –</option>
              {baus.map(b=>(
                <option key={b.id} value={b.id}>
                  {(b.nummer ? b.nummer+" · " : "") + b.name}
                </option>
              ))}
            </select>
          </label>
          <a
            className="border rounded px-3 py-1"
            href={`/api/admin/zeiten/export?from=${from}&to=${to}${baustelleId ? `&baustelle_id=${baustelleId}`:""}`}
          >
            Export (CSV)
          </a>
        </div>
      </section>

      {/* Totals nach Baustelle */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Summen nach Baustelle</h2>
        {!Object.keys(totals).length ? (
          <div className="text-sm opacity-70">Keine Daten im Zeitraum.</div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {Object.entries(totals).map(([id, t]: any) => (
              <li key={id} className="p-3 flex items-center justify-between">
                <div className="text-sm">
                  <div className="font-medium">
                    {(t.nummer ? t.nummer + " · " : "") + t.name}
                  </div>
                </div>
                <div className="text-sm">
                  <span className="mr-4">Std: <strong>{Number(t.hours||0).toFixed(2)}</strong></span>
                  <span className="mr-4">MA-Std: <strong>{Number(t.ma_hours||0).toFixed(2)}</strong></span>
                  <span>Schnittgut: <strong>{Number(t.schnitt||0).toFixed(2)} m³</strong></span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Liste gruppiert nach Baustelle */}
      {[...groups.entries()].map(([bid, arr])=>{
        const meta = totals[bid] || {};
        return (
          <section key={bid} className="rounded-xl border p-4">
            <h3 className="font-semibold mb-2">
              {(meta.nummer ? meta.nummer + " · " : "") + (meta.name || "Baustelle")}
              <span className="text-xs opacity-70 ml-2">({arr.length} Einträge)</span>
            </h3>
            <ul className="divide-y rounded border bg-white">
              {arr.map(r=>(
                <li key={r.id} className="p-3 grid md:grid-cols-10 gap-2 text-sm">
                  <div className="md:col-span-2"><strong>{r.datum}</strong></div>
                  <div>{r.time_von}–{r.time_bis}</div>
                  <div>Pause {r.pause_min}m</div>
                  <div>Crew {r.crew_size}</div>
                  <div>{Number(r.hours||0).toFixed(2)} h</div>
                  <div>{Number(r.ma_sum_hours||0).toFixed(2)} MA-Std</div>
                  <div>{r.schnittgut_m3 == null ? "" : `${Number(r.schnittgut_m3).toFixed(2)} m³`}</div>
                  <div className="md:col-span-2">{Array.isArray(r.mitarbeiter_namen) ? r.mitarbeiter_namen.join(", ") : ""}</div>
                  <div className="md:col-span-2 opacity-70">{r.note || ""}</div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
