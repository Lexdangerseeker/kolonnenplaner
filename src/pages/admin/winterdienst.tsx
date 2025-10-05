import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Item = {
  id?: string;
  projektnr?: string | null;
  name?: string | null;
  adresse?: string | null;
  plz?: string | null;
  ort?: string | null;
  kolonne?: number | null;
  reihenfolge?: number | null;
  aktiv?: boolean | null;
  hinweis?: string | null;
};

function txt(x: any) { return (x ?? "").toString(); }
function num(x: any) { const n = Number(x); return Number.isFinite(n) ? n : 0; }

export default function AdminWinterdienstBaustellen() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  // form state
  const [name, setName] = useState("");
  const [adresse, setAdresse] = useState("");
  const [plz, setPlz] = useState("");
  const [ort, setOrt] = useState("");
  const [projektnr, setProjektnr] = useState("");
  const [kolonne, setKolonne] = useState<number | "">("");
  const [reihenfolge, setReihenfolge] = useState<number | "">("");
  const [hinweis, setHinweis] = useState("");

  async function load() {
    setLoading(true); setErr(null); setOk(null);
    try {
      const r = await fetch("/api/admin/winterdienst/baustellen?t="+Date.now(), { cache: "no-store" });
      const js = await r.json().catch(()=>({ items: [] as Item[] }));
      if (!r.ok) throw new Error(txt((js as any)?.error) || ("HTTP "+r.status));
      setItems(Array.isArray(js.items) ? js.items : []);
    } catch(e:any) {
      setErr(e?.message || String(e));
    } finally { setLoading(false); }
  }

  useEffect(()=>{ load(); }, []);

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
        kolonne: kolonne === "" ? null : Number(kolonne),
        reihenfolge: reihenfolge === "" ? null : Number(reihenfolge),
        aktiv: true,
        hinweis: txt(hinweis)
      };
      const r = await fetch("/api/admin/winterdienst/baustellen", {
        method: "POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify(body)
      });
      const js = await r.json().catch(()=>({}));
      if (!r.ok) throw new Error((js as any)?.error || ("HTTP "+r.status));
      setOk("Baustelle angelegt.");
      // reset kleines Formular
      setName(""); setAdresse(""); setPlz(""); setOrt(""); setProjektnr(""); setKolonne(""); setReihenfolge(""); setHinweis("");
      await load();
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  const active = useMemo(()=> (items || []).filter(x => x.aktiv !== false), [items]);
  const archived = useMemo(()=> (items || []).filter(x => x.aktiv === false), [items]);

  return (
    <main className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Admin \u00b7 Winterdienstbaustellen</h1>
      <div className="text-sm"><Link href="/admin" className="underline opacity-80">Zur Admin-Startseite</Link></div>

      {err && <div className="text-sm bg-red-50 text-red-700 p-2 rounded">Fehler: {err}</div>}
      {ok && <div className="text-sm bg-green-50 text-green-700 p-2 rounded">{ok}</div>}

      <section className="border rounded-xl bg-white p-3 space-y-3">
        <h2 className="font-semibold text-base">Baustelle anlegen</h2>
        <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm grid gap-1">
            <span>Name*</span>
            <input value={name} onChange={e=>setName(e.target.value)} required className="border rounded px-2 py-1" />
          </label>
          <label className="text-sm grid gap-1">
            <span>Adresse</span>
            <input value={adresse} onChange={e=>setAdresse(e.target.value)} className="border rounded px-2 py-1" />
          </label>
          <label className="text-sm grid gap-1">
            <span>PLZ</span>
            <input value={plz} onChange={e=>setPlz(e.target.value)} className="border rounded px-2 py-1" />
          </label>
          <label className="text-sm grid gap-1">
            <span>Ort</span>
            <input value={ort} onChange={e=>setOrt(e.target.value)} className="border rounded px-2 py-1" />
          </label>
          <label className="text-sm grid gap-1">
            <span>Projekt-Nr.</span>
            <input value={projektnr} onChange={e=>setProjektnr(e.target.value)} className="border rounded px-2 py-1" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm grid gap-1">
              <span>Kolonne</span>
              <input type="number" value={kolonne} onChange={e=>setKolonne(e.target.value === "" ? "" : Number(e.target.value))} className="border rounded px-2 py-1" />
            </label>
            <label className="text-sm grid gap-1">
              <span>Reihenfolge</span>
              <input type="number" value={reihenfolge} onChange={e=>setReihenfolge(e.target.value === "" ? "" : Number(e.target.value))} className="border rounded px-2 py-1" />
            </label>
          </div>
          <label className="md:col-span-2 text-sm grid gap-1">
            <span>Hinweis</span>
            <input value={hinweis} onChange={e=>setHinweis(e.target.value)} className="border rounded px-2 py-1" />
          </label>

        <div className="md:col-span-2">
          <button type="submit" className="border rounded px-3 py-1">Baustelle anlegen</button>
        </div>
        </form>
      </section>

      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm font-semibold">Baustellen (aktiv)</div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Projekt</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Adresse</th>
                <th className="text-left px-3 py-2">PLZ</th>
                <th className="text-left px-3 py-2">Ort</th>
                <th className="text-right px-3 py-2">Kol.</th>
                <th className="text-right px-3 py-2">Reih.</th>
              </tr>
            </thead>
            <tbody>
              {active.map((b, i) => (
                <tr key={b.id || "a-"+i} className="border-t">
                  <td className="px-3 py-2">{txt(b.projektnr)}</td>
                  <td className="px-3 py-2">{txt(b.name)}</td>
                  <td className="px-3 py-2">{txt(b.adresse)}</td>
                  <td className="px-3 py-2">{txt(b.plz)}</td>
                  <td className="px-3 py-2">{txt(b.ort)}</td>
                  <td className="px-3 py-2 text-right">{b.kolonne ?? ""}</td>
                  <td className="px-3 py-2 text-right">{b.reihenfolge ?? ""}</td>
                </tr>
              ))}
              {!active.length && !loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={7}>Keine Eintr\u00E4ge.</td></tr>}
              {loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={7}>Lade\u2026</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border rounded-xl bg-white">
        <div className="px-3 py-2 text-sm font-semibold">Baustellen (archiviert)</div>
        <div className="overflow-auto">
          <table className="min-w-full text-sm border-t">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">Projekt</th>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Adresse</th>
                <th className="text-left px-3 py-2">PLZ</th>
                <th className="text-left px-3 py-2">Ort</th>
                <th className="text-right px-3 py-2">Kol.</th>
                <th className="text-right px-3 py-2">Reih.</th>
              </tr>
            </thead>
            <tbody>
              {archived.map((b, i) => (
                <tr key={b.id || "z-"+i} className="border-t">
                  <td className="px-3 py-2">{txt(b.projektnr)}</td>
                  <td className="px-3 py-2">{txt(b.name)}</td>
                  <td className="px-3 py-2">{txt(b.adresse)}</td>
                  <td className="px-3 py-2">{txt(b.plz)}</td>
                  <td className="px-3 py-2">{txt(b.ort)}</td>
                  <td className="px-3 py-2 text-right">{b.kolonne ?? ""}</td>
                  <td className="px-3 py-2 text-right">{b.reihenfolge ?? ""}</td>
                </tr>
              ))}
              {!archived.length && !loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={7}>Keine Eintr\u00E4ge.</td></tr>}
              {loading && <tr><td className="px-3 py-3 text-center opacity-70" colSpan={7}>Lade\u2026</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}