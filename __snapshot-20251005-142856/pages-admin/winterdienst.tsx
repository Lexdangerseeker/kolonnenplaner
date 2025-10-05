import React, { useEffect, useState } from "react";

type Baustelle = { id: string; projektnr?: string; name?: string; adresse?: string; ort?: string; reihenfolge?: number; kolonne?: number; hinweis?: string | null; };
type ApiList = { items: Baustelle[] };

export default function AdminWinterdienst() {
  const [kolonne, setKolonne] = useState<number>(1);
  const [items, setItems] = useState<Baustelle[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true); setErr(null);
    try {
      const r = await fetch(`/api/admin/winterdienst/baustellen?kolonne=${kolonne}&t=${Date.now()}`, { cache:"no-store" });
      const js: ApiList = await r.json();
      if (!r.ok) throw new Error((js as any)?.error || `HTTP ${r.status}`);
      setItems(Array.isArray(js?.items) ? js.items : []);
    } catch (e:any) { setErr(e?.message || String(e)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [kolonne]);

  async function erledigt(id: string) {
    try {
      const r = await fetch("/api/admin/winterdienst/erledigt", { method:"POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify({ baustelle_id: id }) });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Speichern");
      await load();
    } catch(e:any) { alert(e?.message || String(e)); }
  }

  return (
    <main className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Winterdienst · Erledigen</h1>

      <div className="flex gap-2 items-center">
        <label className="text-sm">Kolonne:&nbsp;
          <select className="border rounded px-2 py-1" value={kolonne} onChange={e => setKolonne(Number(e.target.value))}>
            <option value={1}>Kolonne 1</option>
            <option value={2}>Kolonne 2</option>
            <option value={3}>Kolonne 3</option>
          </select>
        </label>
        <button className="border rounded px-3 py-1" onClick={load} disabled={loading}>{loading ? "Lade…" : "Aktualisieren"}</button>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}

      <ul className="space-y-2">
        {items.map(b => (
          <li key={b.id} className="border rounded p-3 flex items-center gap-3">
            <div className="flex-1">
              <div className="font-semibold">{b.name || b.projektnr}</div>
              <div className="text-sm opacity-75">{b.adresse} {b.ort ? `· ${b.ort}` : ""}</div>
              {b.hinweis ? <div className="text-xs opacity-70 mt-1">{b.hinweis}</div> : null}
            </div>
            <button className="border rounded px-3 py-1" onClick={() => erledigt(b.id)}>Erledigt</button>
          </li>
        ))}
        {!items.length && !loading && <li className="opacity-60">Keine aktiven Baustellen in dieser Kolonne.</li>}
      </ul>
    </main>
  );
}