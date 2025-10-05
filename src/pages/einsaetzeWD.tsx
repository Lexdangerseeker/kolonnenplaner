import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

type Item = {
  id: string;
  projektnr?: string | null;
  kunden_nr?: string | null;
  name?: string | null;
  adresse?: string | null;
  plz?: string | null;
  ort?: string | null;
  kolonne?: number | null;
  reihenfolge?: number | null;
  hinweis?: string | null;
  wurfzettel_hinweis?: string | null;
  pos?: number | null;
  done?: boolean;
};

function todayISO() { return new Date().toISOString().slice(0,10); }
function s(x:any){ return (x ?? "").toString(); }

export default function EinsaetzeWD() {
  const [kolonne, setKolonne] = useState<number>(1);
  const [datum, setDatum] = useState<string>(todayISO());
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const dragIndex = useRef<number | null>(null);

  async function load() {
    setLoading(true); setErr(null); setMsg(null);
    try {
      const u = new URL(location.origin + "/api/ma/wd/list");
      u.searchParams.set("kolonne", String(kolonne));
      u.searchParams.set("date", datum);
      const r = await fetch(u.toString(), { cache:"no-store" });
      const js = await r.json();
      if(!r.ok) throw new Error(js?.error || ("HTTP "+r.status));
      setItems(Array.isArray(js.items)? js.items : []);
    } catch(e:any) {
      setErr(e?.message || String(e));
    } finally { setLoading(false); }
  }

  useEffect(()=>{ load(); }, [kolonne, datum]);

  async function saveOrder(list: Item[]) {
    try {
      const body = { kolonne, date: datum, ids: list.map(x => x.id) };
      const r = await fetch("/api/ma/wd/order", { method:"PUT", headers:{ "Content-Type":"application/json"}, body: JSON.stringify(body) });
      const js = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(js?.error || ("HTTP "+r.status));
      setMsg("Reihenfolge gespeichert.");
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  function onDragStart(i:number){ return (ev:React.DragEvent) => { dragIndex.current = i; ev.dataTransfer.effectAllowed = "move"; }; }
  function onDragOver(i:number){ return (ev:React.DragEvent) => { ev.preventDefault(); ev.dataTransfer.dropEffect = "move"; }; }
  function onDrop(i:number){ return async (ev:React.DragEvent) => {
    ev.preventDefault();
    const from = dragIndex.current;
    dragIndex.current = null;
    if(from==null || from===i) return;
    const next = items.slice();
    const [moved] = next.splice(from,1);
    next.splice(i,0,moved);
    setItems(next);
    await saveOrder(next);
  }; }

  async function markDone(id:string){
    try {
      const r = await fetch("/api/ma/wd/done", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ kolonne, date: datum, baustelle_id: id })});
      const js = await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(js?.error || ("HTTP "+r.status));
      setItems(prev => prev.map(x => x.id===id ? { ...x, done:true } : x));
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  const open = useMemo(()=> items.filter(x=>!x.done), [items]);
  const done = useMemo(()=> items.filter(x=>x.done), [items]);

  return (
    <main className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Einsätze · Winterdienst</h1>
          <div className="text-sm">
            <Link href="/arbeitszeiten" className="underline opacity-80">Zur Arbeitszeiten-Seite</Link>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="text-sm grid gap-1">
            <span className="text-xs opacity-70">Kolonne</span>
            <select value={kolonne} onChange={e=>setKolonne(Number(e.target.value))} className="border rounded px-2 py-1">
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <label className="text-sm grid gap-1">
            <span className="text-xs opacity-70">Datum</span>
            <input type="date" value={datum} onChange={e=>setDatum(e.target.value)} className="border rounded px-2 py-1" />
          </label>
        </div>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}
      {msg && <div className="text-sm bg-green-50 text-green-700 p-2 rounded">{msg}</div>}

      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm font-semibold">Laufzettel (offen)</div>
        <div className="grid gap-3 p-3">
          {open.map((b, i) => (
            <div key={b.id}
              className="border rounded-xl p-3 bg-white shadow-sm flex items-center justify-between gap-3"
              draggable
              onDragStart={onDragStart(i)}
              onDragOver={onDragOver(i)}
              onDrop={onDrop(i)}
            >
              <div className="min-w-0">
                <div className="font-semibold truncate">{s(b.name)}</div>
                <div className="text-sm opacity-80 truncate">{s(b.adresse)}{b.plz ? ", "+s(b.plz) : ""}{b.ort ? " "+s(b.ort) : ""}</div>
                <div className="text-xs opacity-70">
                  {s(b.projektnr) ? "Projekt: "+s(b.projektnr)+" · " : ""}{s(b.kunden_nr) ? "Kunde: "+s(b.kunden_nr)+" · " : ""}Kolonne {b.kolonne ?? "-"}{typeof b.pos==="number" ? " · Pos "+b.pos : ""}
                </div>
                {s(b.wurfzettel_hinweis) && <div className="text-xs mt-1">📝 Wurfzettel: {s(b.wurfzettel_hinweis)}</div>}
                {s(b.hinweis) && <div className="text-xs opacity-80">ℹ️ Hinweis: {s(b.hinweis)}</div>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="cursor-grab select-none px-2 py-1 border rounded">☰</div>
                <button className="border rounded px-3 py-1" onClick={()=>markDone(b.id)}>Erledigt</button>
              </div>
            </div>
          ))}
          {!open.length && <div className="text-sm opacity-70">Alles erledigt 🎉</div>}
        </div>
      </section>

      {done.length > 0 && (
        <section className="border rounded-xl bg-white">
          <div className="px-3 py-2 text-sm font-semibold">Erledigt heute</div>
          <div className="grid gap-2 p-3">
            {done.map((b) => (
              <div key={b.id} className="border rounded-xl p-2 bg-gray-50 opacity-70">
                <div className="text-sm">✔ {s(b.name)} <span className="opacity-70">({s(b.projektnr)})</span></div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
