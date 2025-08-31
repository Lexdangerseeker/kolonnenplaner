// src/pages/arbeitszeit.tsx
import React, { useEffect, useMemo, useState } from "react";

function todayISO() {
  const d = new Date();
  d.setHours(0,0,0,0);
  return d.toISOString().slice(0,10);
}
function nowHM() {
  const d = new Date();
  const h = String(d.getHours()).padStart(2,"0");
  const m = String(d.getMinutes()).padStart(2,"0");
  return `${h}:${m}`;
}
function addDaysISO(iso:string, n:number) {
  const d = new Date(iso+"T00:00:00Z"); d.setUTCDate(d.getUTCDate()+n);
  return d.toISOString().slice(0,10);
}
type Row = {
  id: string;
  datum: string;
  time_von: string | null;
  time_bis: string | null;
  pause_min: number;
  art: "arbeit" | "urlaub" | "krank" | "sonstiges";
  fahrer: boolean;
  note?: string | null;
  hours: number;
  created_at: string;
};

export default function ArbeitszeitPage() {
  // Login UI (PIN → Cookie)
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [authed, setAuthed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Filter / Range
  const [from, setFrom] = useState(addDaysISO(todayISO(), -14));
  const [to, setTo] = useState(todayISO());

  // Erfassung
  const [datum, setDatum] = useState(todayISO());
  const [art, setArt] = useState<"arbeit"|"urlaub"|"krank"|"sonstiges">("arbeit");
  const [von, setVon] = useState("07:00");
  const [bis, setBis] = useState(nowHM());
  const [pause, setPause] = useState(0);
  const [fahrer, setFahrer] = useState(false);
  const [note, setNote] = useState("");

  // Liste
  const [rows, setRows] = useState<Row[]>([]);
  const total = useMemo(()=> rows.reduce((s,r)=>s+Number(r.hours||0),0), [rows]);

  useEffect(()=> {
    // Autologin-Gefühl: wir probieren /api/ma/time/list ohne Credentials → 401/200
    (async ()=>{
      try {
        const u = `/api/ma/time/list?from=${from}&to=${to}`;
        const r = await fetch(u);
        if (r.ok) {
          const js = await r.json();
          setRows(js.items || []);
          setAuthed(true);
        }
      } catch {}
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  async function login(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/ma/auth/pin", {
        method: "POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify({ name: name.trim(), pin: pin.trim() }),
      });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Login fehlgeschlagen");
      setAuthed(true); setMsg("Angemeldet.");
      await reload();
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }
  async function logout() {
    await fetch("/api/ma/auth/logout");
    setAuthed(false);
    setRows([]);
  }

  async function reload() {
    try {
      const r = await fetch(`/api/ma/time/list?from=${from}&to=${to}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Laden fehlgeschlagen.");
      setRows(js.items || []);
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(null); setMsg(null);
    try {
      const body:any = { datum, art, note, fahrer };
      if (art === "arbeit") {
        body.time_von = von;
        body.time_bis = bis;
        body.pause_min = Number(pause||0);
      }
      const r = await fetch("/api/ma/time/create", {
        method: "POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify(body),
      });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Speichern fehlgeschlagen");
      setMsg("Gespeichert.");
      // Defaults erneuern
      setBis(nowHM());
      setPause(0);
      setNote("");
      await reload();
    } catch(e:any) {
      setErr(e?.message || String(e));
    }
  }

  if (!authed) {
    return (
      <main className="p-6 max-w-md mx-auto space-y-4">
        <h1 className="text-xl font-bold">Arbeitszeit</h1>
        <form onSubmit={login} className="grid gap-3 border rounded-xl p-4">
          <label className="grid gap-1">
            <span className="text-sm">Name</span>
            <input className="border rounded px-2 py-1" value={name} onChange={e=>setName(e.target.value)} placeholder="z. B. Max oder Nachname"/>
          </label>
          <label className="grid gap-1">
            <span className="text-sm">PIN (4-stellig)</span>
            <input className="border rounded px-2 py-1 tracking-widest" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,4))} inputMode="numeric" />
          </label>
          {err && <div className="text-sm text-red-600">{err}</div>}
          <div className="flex gap-2">
            <button className="border rounded px-3 py-1 hover:bg-black/5" type="submit">Anmelden</button>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Arbeitszeit</h1>
        <div className="flex gap-2">
          <button className="border rounded px-3 py-1 text-sm" onClick={logout}>Abmelden</button>
        </div>
      </div>

      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}
      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}

      {/* Erfassungsformular */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Neu erfassen</h2>
        <form onSubmit={save} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1">
            <span className="text-sm">Datum</span>
            <input className="border rounded px-2 py-1" type="date" value={datum} onChange={e=>setDatum(e.target.value)} />
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Art</span>
            <select className="border rounded px-2 py-1" value={art} onChange={e=>setArt(e.target.value as any)}>
              <option value="arbeit">Arbeit</option>
              <option value="urlaub">Urlaub</option>
              <option value="krank">Krank</option>
              <option value="sonstiges">Sonstiges</option>
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Fahrer?</span>
            <select className="border rounded px-2 py-1" value={fahrer ? "1":"0"} onChange={e=>setFahrer(e.target.value==="1")}>
              <option value="0">Nein</option>
              <option value="1">Ja</option>
            </select>
          </label>

          {art === "arbeit" && (
            <>
              <label className="grid gap-1">
                <span className="text-sm">Von</span>
                <input className="border rounded px-2 py-1" type="time" value={von} onChange={e=>setVon(e.target.value)} />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Bis (Vorschlag: jetzt)</span>
                <input className="border rounded px-2 py-1" type="time" value={bis} onChange={e=>setBis(e.target.value)} />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Pause (Minuten)</span>
                <input className="border rounded px-2 py-1" type="number" min={0} value={pause} onChange={e=>setPause(parseInt(e.target.value||"0",10))} />
              </label>
            </>
          )}

          <label className="md:col-span-3 grid gap-1">
            <span className="text-sm">Notiz</span>
            <input className="border rounded px-2 py-1" value={note} onChange={e=>setNote(e.target.value)} placeholder="optional" />
          </label>

          <div className="md:col-span-3">
            <button className="border rounded px-3 py-1" type="submit">Speichern</button>
          </div>
        </form>
      </section>

      {/* Filter + Export */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Meine Einträge</h2>
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <label className="grid gap-1">
            <span className="text-sm">Von</span>
            <input className="border rounded px-2 py-1" type="date" value={from} onChange={e=>setFrom(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Bis</span>
            <input className="border rounded px-2 py-1" type="date" value={to} onChange={e=>setTo(e.target.value)} />
          </label>
          <button className="border rounded px-3 py-1" onClick={reload}>Aktualisieren</button>
          <a className="border rounded px-3 py-1" href={`/api/ma/time/export?from=${from}&to=${to}`}>Export (CSV)</a>
          <div className="ml-auto text-sm">
            Summe: <strong>{total.toFixed(2)} h</strong>
          </div>
        </div>

        {!rows.length ? (
          <div className="text-sm opacity-70">Keine Einträge im Zeitraum.</div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {rows.map(r => (
              <li key={r.id} className="p-3 grid md:grid-cols-6 gap-2 text-sm">
                <div><strong>{r.datum}</strong></div>
                <div>{r.art}</div>
                <div>{r.time_von ?? "—"}–{r.time_bis ?? "—"}</div>
                <div>Pause {r.pause_min} min</div>
                <div>{r.fahrer ? "Fahrer" : ""}</div>
                <div className="text-right">{Number(r.hours || 0).toFixed(2)} h</div>
                {r.note && <div className="md:col-span-6 text-xs opacity-70">Notiz: {r.note}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
