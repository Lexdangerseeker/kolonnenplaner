import React, { useEffect, useMemo, useState } from "react";

type Baustelle = {
  id?: string;
  projektnr?: string;
  name?: string;
  adresse?: string;
  plz?: string;
  ort?: string;
  kolonne?: number;
  reihenfolge?: number;
  aktiv?: boolean;
  hinweis?: string | null;
};

export default function AdminBaustellenWinterdienst() {
  const [items, setItems] = useState<Baustelle[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [kolonne, setKolonne] = useState<number | "">("");

  async function load() {
    setLoading(true); setErr(null);
    try {
      const q = kolonne ? `?kolonne=${kolonne}` : "";
      const r = await fetch(`/api/admin/winterdienst/baustellen${q}&t=${Date.now()}`, { cache: "no-store" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || `HTTP ${r.status}`);
      setItems(Array.isArray(js?.items) ? js.items : []);
    } catch (e:any) { setErr(e?.message || String(e)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); /* reload on kolonne change */ }, [kolonne]);

  async function save(row: Baustelle) {
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen", {
        method: row.id ? "PATCH" : "POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify(row)
      });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Speichern");
      await load();
    } catch(e:any) { alert(e?.message || String(e)); }
  }

  function editField(id: string | undefined, key: keyof Baustelle, val: any) {
    setItems(prev => prev.map(b => (String(b.id) === String(id) ? { ...b, [key]: val } : b)));
  }

  function addRow() {
    setItems(prev => [{ projektnr: "", name: "", adresse: "", plz: "", ort: "", kolonne: 1, reihenfolge: 1, aktiv: true, hinweis: "" }, ...prev]);
  }

  return (
    <main className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Stammdaten · Winterdienst</h1>

      <div className="flex gap-2 items-center">
        <label className="text-sm">Kolonne:&nbsp;
          <select className="border rounded px-2 py-1" value={kolonne as any} onChange={e => setKolonne(e.target.value ? Number(e.target.value) : "")}>
            <option value="">(alle)</option>
            <option value="1">Kolonne 1</option>
            <option value="2">Kolonne 2</option>
            <option value="3">Kolonne 3</option>
          </select>
        </label>
        <button className="border rounded px-3 py-1" onClick={load} disabled={loading}>{loading ? "Laden…" : "Aktualisieren"}</button>
        <button className="border rounded px-3 py-1 ml-auto" onClick={addRow}>Neu</button>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}

      <div className="overflow-auto">
        <table className="min-w-[980px] w-full text-sm border">
          <thead className="bg-gray-50">
            <tr className="border-b">
              <th className="text-left px-2 py-2">Projektnr</th>
              <th className="text-left px-2 py-2">Name</th>
              <th className="text-left px-2 py-2">Adresse</th>
              <th className="text-left px-2 py-2">PLZ</th>
              <th className="text-left px-2 py-2">Ort</th>
              <th className="text-right px-2 py-2">Kolonne</th>
              <th className="text-right px-2 py-2">Reihenfolge</th>
              <th className="text-center px-2 py-2">Aktiv</th>
              <th className="text-left px-2 py-2">Hinweis</th>
              <th className="text-right px-2 py-2">Aktion</th>
            </tr>
          </thead>
          <tbody>
            {items.map((b, i) => (
              <tr key={String(b.id || i)} className="border-t">
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-40" value={b.projektnr || ""} onChange={e => editField(b.id, "projektnr", e.target.value)} /></td>
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-56" value={b.name || ""} onChange={e => editField(b.id, "name", e.target.value)} /></td>
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-64" value={b.adresse || ""} onChange={e => editField(b.id, "adresse", e.target.value)} /></td>
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-20" value={b.plz || ""} onChange={e => editField(b.id, "plz", e.target.value)} /></td>
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-40" value={b.ort || ""} onChange={e => editField(b.id, "ort", e.target.value)} /></td>
                <td className="px-2 py-1 text-right"><input type="number" min={1} max={3} className="border rounded px-2 py-1 w-20 text-right" value={b.kolonne ?? 1} onChange={e => editField(b.id, "kolonne", Number(e.target.value))} /></td>
                <td className="px-2 py-1 text-right"><input type="number" className="border rounded px-2 py-1 w-24 text-right" value={b.reihenfolge ?? 1} onChange={e => editField(b.id, "reihenfolge", Number(e.target.value))} /></td>
                <td className="px-2 py-1 text-center"><input type="checkbox" checked={!!b.aktiv} onChange={e => editField(b.id, "aktiv", e.target.checked)} /></td>
                <td className="px-2 py-1"><input className="border rounded px-2 py-1 w-64" value={b.hinweis || ""} onChange={e => editField(b.id, "hinweis", e.target.value)} /></td>
                <td className="px-2 py-1 text-right">
                  <button className="border rounded px-2 py-1" onClick={() => save(b)}>Speichern</button>
                </td>
              </tr>
            ))}
            {!items.length && !loading && <tr><td colSpan={10} className="px-3 py-4 text-center opacity-60">Keine Daten.</td></tr>}
            {loading && <tr><td colSpan={10} className="px-3 py-4 text-center opacity-60">Lade…</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}