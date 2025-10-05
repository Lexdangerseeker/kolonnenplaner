import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Item = {
  id?: string;
  projektnr?: string | null;
  kunden_nr?: string | null;
  name?: string | null;
  adresse?: string | null;
  plz?: string | null;
  ort?: string | null;
  kolonne?: number | null;
  reihenfolge?: number | null;
  aktiv?: boolean | null;
  hinweis?: string | null;
  wurfzettel_hinweis?: string | null;
  created_at?: string | null;
};

function txt(x: any) { return (x ?? "").toString(); }
function toStr(x: any) { return (x === null || x === undefined) ? "" : String(x); }
function norm(s: string) { return (s || "").toLowerCase(); }

export default function AdminBaustellenWinterdienst() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // Suche
  const [query, setQuery] = useState("");
  const q = norm(query);

  // Formular: anlegen
  const [name, setName] = useState("");
  const [adresse, setAdresse] = useState("");
  const [plz, setPlz] = useState("");
  const [ort, setOrt] = useState("");
  const [projektnr, setProjektnr] = useState("");
  const [kundenNr, setKundenNr] = useState("");
  const [kolonne, setKolonne] = useState<number | "">("");
  const [reihenfolge, setReihenfolge] = useState<number | "">("");
  const [hinweis, setHinweis] = useState("");
  const [wurfzettel, setWurfzettel] = useState("");

  // Bearbeiten
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Item | null>(null);

  async function load() {
    setLoading(true); setErr(null); setOk(null);
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen?t=" + Date.now(), { cache: "no-store" });
      const js = await r.json().catch(() => ({ items: [] as Item[] }));
      if (!r.ok) throw new Error(txt((js as any)?.error) || ("HTTP " + r.status));
      const list = Array.isArray(js.items) ? js.items : [];
      setItems(list.map((x: Item) => ({ ...x, aktiv: x.aktiv !== false })));
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setOk(null);
    try {
      const body: Item = {
        name: txt(name),
        adresse: txt(adresse),
        plz: txt(plz),
        ort: txt(ort),
        projektnr: txt(projektnr),
        kunden_nr: txt(kundenNr),
        kolonne: kolonne === "" ? null : Number(kolonne),
        reihenfolge: reihenfolge === "" ? null : Number(reihenfolge),
        aktiv: true,
        hinweis: txt(hinweis),
        wurfzettel_hinweis: txt(wurfzettel)
      };
      const r = await fetch("/api/admin/winterdienst/baustellen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((js as any)?.error || ("HTTP " + r.status));
      setOk("Baustelle angelegt.");
      setName(""); setAdresse(""); setPlz(""); setOrt(""); setProjektnr(""); setKundenNr(""); setKolonne(""); setReihenfolge(""); setHinweis(""); setWurfzettel("");
      await load();
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  }

  function startEdit(b: Item) { setEditId(b.id || null); setDraft({ ...b }); }
  function cancelEdit() { setEditId(null); setDraft(null); }

  async function saveEdit() {
    if (!draft || !draft.id) return;
    setErr(null); setOk(null);
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft)
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((js as any)?.error || ("HTTP " + r.status));
      setOk("Gespeichert.");
      setEditId(null); setDraft(null);
      await load();
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  async function toggleAktiv(id?: string, aktiv?: boolean | null) {
    if (!id) return;
    setErr(null); setOk(null);
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, aktiv: !(aktiv === false ? false : true) })
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((js as any)?.error || ("HTTP " + r.status));
      await load();
    } catch (e:any) { setErr(e?.message || String(e)); }
  }

  async function shiftOrder(id?: string, shift:number = 0) {
    if (!id || !shift) return;
    try {
      await fetch("/api/admin/winterdienst/baustellen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, shift })
      });
      await load();
    } catch {}
  }

  async function hardDelete(id?: string) {
    if (!id) return;
    if (!confirm("Wirklich endgültig löschen?")) return;
    setErr(null); setOk(null);
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen?id=" + encodeURIComponent(id), { method: "DELETE" });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((js as any)?.error || ("HTTP " + r.status));
      await load();
    } catch (e:any) { setErr(e?.message || String(e)); }
  }

  const filtered = useMemo(() => {
    const q = norm(query);
    if (!q) return items;
    return (items || []).filter((b) => {
      const hay =
        (toStr(b.name) + " " +
         toStr(b.adresse) + " " +
         toStr(b.plz) + " " +
         toStr(b.ort) + " " +
         toStr(b.projektnr) + " " +
         toStr(b.kunden_nr) + " " +
         toStr(b.kolonne) + " " +
         toStr(b.reihenfolge) + " " +
         toStr(b.hinweis) + " " +
         toStr(b.wurfzettel_hinweis)).toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  const active = useMemo(() => (filtered || []).filter(x => x.aktiv !== false), [filtered]);
  const archived = useMemo(() => (filtered || []).filter(x => x.aktiv === false), [filtered]);

  return (
    <main className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Admin · Baustellen Winterdienst</h1>
          <div className="text-sm">
            <Link href="/admin" className="underline opacity-80">Zur Admin-Startseite</Link>
          </div>
        </div>

        {/* Suche */}
        <div className="min-w-[280px]">
          <label className="text-xs block mb-1 opacity-70">Suche (Name, Adresse, Ort, Projekt, Kunden-Nr., …)</label>
          <div className="flex gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="z. B. WD-0001 oder 45475" className="w-full border rounded px-2 py-1" />
            {query && <button type="button" onClick={() => setQuery("")} title="Suche löschen" className="border rounded px-2 py-1">×</button>}
          </div>
        </div>
      </div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}
      {ok && <div className="text-sm bg-green-50 text-green-700 p-2 rounded">{ok}</div>}

      {/* Anlegen */}
      <section className="border rounded-xl bg-white p-3 space-y-3">
        <h2 className="font-semibold text-base">Baustelle anlegen</h2>
        <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm grid gap-1"><span>Name*</span><input value={name} onChange={e=>setName(e.target.value)} required className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1"><span>Adresse</span><input value={adresse} onChange={e=>setAdresse(e.target.value)} className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1"><span>PLZ</span><input value={plz} onChange={e=>setPlz(e.target.value)} className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1"><span>Ort</span><input value={ort} onChange={e=>setOrt(e.target.value)} className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1"><span>Projekt-Nr.</span><input value={projektnr} onChange={e=>setProjektnr(e.target.value)} className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1"><span>Kunden-Nr.</span><input value={kundenNr} onChange={e=>setKundenNr(e.target.value)} className="border rounded px-2 py-1" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm grid gap-1"><span>Kolonne</span><input type="number" value={kolonne} onChange={e=>setKolonne(e.target.value === "" ? "" : Number(e.target.value))} className="border rounded px-2 py-1" /></label>
            <label className="text-sm grid gap-1"><span>Reihenfolge</span><input type="number" value={reihenfolge} onChange={e=>setReihenfolge(e.target.value === "" ? "" : Number(e.target.value))} className="border rounded px-2 py-1" /></label>
          </div>
          <label className="text-sm grid gap-1 md:col-span-2"><span>Hinweis (intern)</span><input value={hinweis} onChange={e=>setHinweis(e.target.value)} className="border rounded px-2 py-1" /></label>
          <label className="text-sm grid gap-1 md:col-span-2"><span>Wurfzettel (wo einwerfen?)</span><input value={wurfzettel} onChange={e=>setWurfzettel(e.target.value)} className="border rounded px-2 py-1" /></label>
          <div className="md:col-span-2"><button type="submit" className="border rounded px-3 py-1">Baustelle anlegen</button></div>
        </form>
      </section>

      {/* Liste aktiv */}
      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm font-semibold">Baustellen (aktiv){query ? <> · Treffer: <span className="font-mono">{active.length}</span></> : null}</div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left  px-3 py-2">Projekt</th>
                <th className="text-left  px-3 py-2">Kunde</th>
                <th className="text-left  px-3 py-2">Name</th>
                <th className="text-left  px-3 py-2">Adresse</th>
                <th className="text-left  px-3 py-2">PLZ</th>
                <th className="text-left  px-3 py-2">Ort</th>
                <th className="text-right px-3 py-2">Kol.</th>
                <th className="text-right px-3 py-2">Reih.</th>
                <th className="text-left  px-3 py-2">Wurfzettel</th>
                <th className="text-right px-3 py-2">Aktion</th>
              </tr>
            </thead>
            <tbody>
              {active.map((b) => {
                const editing = editId === b.id;
                if (!editing) return (
                  <tr key={b.id} className="border-t">
                    <td className="px-3 py-2">{toStr(b.projektnr)}</td>
                    <td className="px-3 py-2">{toStr(b.kunden_nr)}</td>
                    <td className="px-3 py-2">{toStr(b.name)}</td>
                    <td className="px-3 py-2">{toStr(b.adresse)}</td>
                    <td className="px-3 py-2">{toStr(b.plz)}</td>
                    <td className="px-3 py-2">{toStr(b.ort)}</td>
                    <td className="px-3 py-2 text-right">{b.kolonne ?? ""}</td>
                    <td className="px-3 py-2 text-right">{b.reihenfolge ?? ""}</td>
                    <td className="px-3 py-2">{toStr(b.wurfzettel_hinweis)}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex gap-2">
                        <button className="border rounded px-2 py-0.5" onClick={()=>shiftOrder(b.id, -1)} title="nach oben">▲</button>
                        <button className="border rounded px-2 py-0.5" onClick={()=>shiftOrder(b.id, +1)} title="nach unten">▼</button>
                        <button className="border rounded px-2 py-0.5" onClick={()=>startEdit(b)} title="Bearbeiten">Bearbeiten</button>
                        <button className="border rounded px-2 py-0.5" onClick={()=>toggleAktiv(b.id, b.aktiv)} title="Archivieren">Archivieren</button>
                        <button className="border rounded px-2 py-0.5 text-red-700" onClick={()=>hardDelete(b.id)} title="Endgültig löschen">Löschen</button>
                      </div>
                    </td>
                  </tr>
                );

                // Edit-Zeile
                return (
                  <tr key={b.id} className="border-t bg-yellow-50/40">
                    <td colSpan={10} className="px-3 py-2">
                      <div className="grid md:grid-cols-3 gap-2">
                        <input className="border rounded px-2 py-1" value={draft?.projektnr || ""} onChange={(e)=>setDraft(d=>({...d!, projektnr: e.target.value}))} placeholder="Projekt-Nr." />
                        <input className="border rounded px-2 py-1" value={draft?.kunden_nr || ""} onChange={(e)=>setDraft(d=>({...d!, kunden_nr: e.target.value}))} placeholder="Kunden-Nr." />
                        <input className="border rounded px-2 py-1" value={draft?.name || ""} onChange={(e)=>setDraft(d=>({...d!, name: e.target.value}))} placeholder="Name" />
                        <input className="border rounded px-2 py-1" value={draft?.adresse || ""} onChange={(e)=>setDraft(d=>({...d!, adresse: e.target.value}))} placeholder="Adresse" />
                        <div className="grid grid-cols-2 gap-2">
                          <input className="border rounded px-2 py-1" value={draft?.plz || ""} onChange={(e)=>setDraft(d=>({...d!, plz: e.target.value}))} placeholder="PLZ" />
                          <input className="border rounded px-2 py-1" value={draft?.ort || ""} onChange={(e)=>setDraft(d=>({...d!, ort: e.target.value}))} placeholder="Ort" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input className="border rounded px-2 py-1" type="number" value={draft?.kolonne ?? ""} onChange={(e)=>setDraft(d=>({...d!, kolonne: e.target.value===""? null : Number(e.target.value)}))} placeholder="Kolonne" />
                          <input className="border rounded px-2 py-1" type="number" value={draft?.reihenfolge ?? ""} onChange={(e)=>setDraft(d=>({...d!, reihenfolge: e.target.value===""? null : Number(e.target.value)}))} placeholder="Reihenfolge" />
                        </div>
                        <input className="border rounded px-2 py-1 md:col-span-3" value={draft?.hinweis || ""} onChange={(e)=>setDraft(d=>({...d!, hinweis: e.target.value}))} placeholder="Hinweis (intern)" />
                        <input className="border rounded px-2 py-1 md:col-span-3" value={draft?.wurfzettel_hinweis || ""} onChange={(e)=>setDraft(d=>({...d!, wurfzettel_hinweis: e.target.value}))} placeholder="Wurfzettel (wo einwerfen?)" />
                      </div>
                      <div className="flex gap-2 mt-2">
                        <button className="border rounded px-3 py-1" onClick={saveEdit}>Speichern</button>
                        <button className="border rounded px-3 py-1" onClick={cancelEdit}>Abbrechen</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!active.length && !loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={10}>Keine Einträge.</td></tr>}
              {loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={10}>Lade…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {/* Liste archiviert */}
      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm font-semibold">Baustellen (archiviert){query ? <> · Treffer: <span className="font-mono">{archived.length}</span></> : null}</div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Projekt</th>
                <th className="text-left px-3 py-2">Kunde</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Adresse</th>
                <th className="text-left px-3 py-2">PLZ</th>
                <th className="text-left px-3 py-2">Ort</th>
                <th className="text-right px-3 py-2">Kol.</th>
                <th className="text-right px-3 py-2">Reih.</th>
                <th className="text-left px-3 py-2">Wurfzettel</th>
                <th className="text-right px-3 py-2">Aktion</th>
              </tr>
            </thead>
            <tbody>
              {archived.map((b) => (
                <tr key={b.id} className="border-t">
                  <td className="px-3 py-2">{toStr(b.projektnr)}</td>
                  <td className="px-3 py-2">{toStr(b.kunden_nr)}</td>
                  <td className="px-3 py-2">{toStr(b.name)}</td>
                  <td className="px-3 py-2">{toStr(b.adresse)}</td>
                  <td className="px-3 py-2">{toStr(b.plz)}</td>
                  <td className="px-3 py-2">{toStr(b.ort)}</td>
                  <td className="px-3 py-2 text-right">{b.kolonne ?? ""}</td>
                  <td className="px-3 py-2 text-right">{b.reihenfolge ?? ""}</td>
                  <td className="px-3 py-2">{toStr(b.wurfzettel_hinweis)}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex gap-2">
                      <button className="border rounded px-2 py-0.5" onClick={()=>toggleAktiv(b.id, b.aktiv)} title="Reaktivieren">Reaktivieren</button>
                      <button className="border rounded px-2 py-0.5 text-red-700" onClick={()=>hardDelete(b.id)} title="Endgültig löschen">Löschen</button>
                    </div>
                  </td>
                </tr>
              ))}
              {!archived.length && !loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={10}>Keine Einträge.</td></tr>}
              {loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={10}>Lade…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    {/** SWITCHBAR: Schnellwechsel **/}
<nav className="mt-4">
  <div className="flex flex-wrap gap-2 text-sm">
    <Link className="border rounded px-3 py-1" href="/arbeitszeiten">Arbeitszeiten</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeMH">Einsätze MH</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeWD">Einsätze WD</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeBaut">Einsätze Baut</Link>
  </div>
</nav>
</main>
  );
}

