// src/components/AdminClient.tsx
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseBrowser";

/* ----------------------------- Styles ----------------------------- */
const T = {
  box: "rounded-xl border p-4",
  lbl: "text-sm font-medium",
  inp: "border rounded px-2 py-1",
  btn: "border rounded px-3 py-1 hover:bg-black/5",
};

function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10);
}

/* ---------------------- Mitarbeiter anlegen ----------------------- */
function MitarbeiterForm({ kolonnen, onCreated }: { kolonnen: any[]; onCreated?: () => void; }) {
  const [name, setName] = useState("");
  const [vorname, setVorname] = useState("");
  const [nachname, setNachname] = useState("");
  const [kolonneId, setKolonneId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!kolonneId && kolonnen?.[0]?.id) setKolonneId(kolonnen[0].id); }, [kolonnen, kolonneId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !vorname.trim()) { alert("Bitte Name und Vorname eingeben."); return; }
    if (!/^\d{4}$/.test(pin)) { alert("PIN muss 4-stellig sein."); return; }
    setBusy(true);
    try {
      const resp = await fetch("/api/admin/mitarbeiter/create", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), vorname: vorname.trim(), nachname: nachname.trim() || null, kolonne_id: kolonneId || null, pin }),
      });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Fehler beim Anlegen.");
      setName(""); setVorname(""); setNachname(""); setPin("");
      onCreated?.();
    } catch (e:any) { alert(e?.message || String(e)); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="flex gap-2 items-end flex-wrap">
      <label className="grid gap-1"><span className={T.lbl}>Name*</span>
        <input className={T.inp} value={name} onChange={(e)=>setName(e.target.value)} placeholder="z. B. Mustermann"/>
      </label>
      <label className="grid gap-1"><span className={T.lbl}>Vorname*</span>
        <input className={T.inp} value={vorname} onChange={(e)=>setVorname(e.target.value)} placeholder="z. B. Max"/>
      </label>
      <label className="grid gap-1"><span className={T.lbl}>Nachname</span>
        <input className={T.inp} value={nachname} onChange={(e)=>setNachname(e.target.value)} placeholder="optional"/>
      </label>
      <label className="grid gap-1"><span className={T.lbl}>Kolonne</span>
        <select className={T.inp} value={kolonneId} onChange={(e)=>setKolonneId(e.target.value)}>
          <option value="">– keine –</option>
          {kolonnen.map((k:any)=> <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1"><span className={T.lbl}>PIN (4-stellig)</span>
        <input className={T.inp + " tracking-widest"} value={pin}
          onChange={(e)=> setPin(e.target.value.replace(/\D/g,"").slice(0,4))} placeholder="••••" inputMode="numeric"/>
      </label>
      <button className={T.btn} type="submit" disabled={busy}>{busy ? "Speichere…" : "Mitarbeiter anlegen"}</button>
    </form>
  );
}

/* --------- Mitarbeiterliste: Bearbeiten / Löschen + Online -------- */
function MitarbeiterList({ items, kolonnen, online, onReload, setMsg }:{
  items:any[]; kolonnen:any[]; online:any[]; onReload:()=>Promise<void>|void; setMsg:(s:string|null)=>void;
}) {
  const [editId, setEditId] = useState<string|null>(null);
  const [draft, setDraft] = useState<Record<string,any>>({});

  function startEdit(m:any) {
    setEditId(m.id);
    setDraft({ id:m.id, name:m.name??"", vorname:m.vorname??"", nachname:m.nachname??"", kolonne_id:m.kolonne_id??"", active:!!m.active, pin:"" });
  }
  function cancel(){ setEditId(null); setDraft({}); }
  async function save() {
    if (!editId) return;
    try {
      const body:any = { id: editId, name: draft.name, vorname: draft.vorname, nachname: draft.nachname || null, kolonne_id: draft.kolonne_id || null, active: !!draft.active };
      if (draft.pin && /^\d{4}$/.test(draft.pin)) body.pin = draft.pin;
      const resp = await fetch("/api/admin/mitarbeiter/update", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify(body) });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Update fehlgeschlagen.");
      setMsg("Mitarbeiter gespeichert."); setEditId(null); setDraft({}); await onReload();
    } catch (e:any) { setMsg(e?.message || String(e)); }
  }
  async function remove(id:string) {
    if (!confirm("Mitarbeiter wirklich löschen?")) return;
    try {
      const resp = await fetch("/api/admin/mitarbeiter/delete", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ id }) });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Löschen fehlgeschlagen.");
      setMsg("Mitarbeiter gelöscht."); await onReload();
    } catch (e:any) { setMsg(e?.message || String(e)); }
  }

  const isOnline = (m:any) => online.some((o) => (o.user_id && m.user_id && o.user_id === m.user_id) || (!m.user_id && o.name && o.name === m.name));
  if (!items?.length) return <div className="text-sm opacity-70">Noch keine Mitarbeiter vorhanden.</div>;

  return (
    <ul className="divide-y">
      {items.map((m) => {
        const editing = editId === m.id;
        const dot = isOnline(m) ? "bg-green-500" : "bg-red-500";
        const kName = kolonnen.find((k:any)=>k.id===m.kolonne_id)?.name;

        if (!editing) {
          return (
            <li key={m.id} className="py-2 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${dot}`}/>
                <span className="font-medium">{m.vorname} {m.nachname || m.name}</span>
                {kName ? <span className="opacity-70 text-sm">· Kolonne {kName}</span> : null}
                {m.active === false ? <span className="ml-2 text-xs px-2 py-0.5 border rounded">inaktiv</span> : null}
              </div>
              <div className="flex items-center gap-3">
                <div className="text-xs opacity-80">
                  PIN: <code>{m.pin_plain ?? "—"}</code>
                  {m.pin_plain ? (
                    <button className="ml-2 underline" onClick={() => typeof navigator !== "undefined" && navigator.clipboard?.writeText(m.pin_plain)} title="In die Zwischenablage kopieren" type="button">kopieren</button>
                  ) : null}
                </div>
                <button className={T.btn} onClick={()=>startEdit(m)}>Bearbeiten</button>
                <button className={T.btn + " text-red-600"} onClick={()=>remove(m.id)}>Löschen</button>
              </div>
            </li>
          );
        }

        return (
          <li key={m.id} className="py-2 space-y-2">
            <div className="grid md:grid-cols-3 gap-2">
              <label className="grid gap-1"><span className="text-sm opacity-70">Name</span>
                <input className={T.inp} value={draft.name||""} onChange={(e)=>setDraft({ ...draft, name: e.target.value })}/>
              </label>
              <label className="grid gap-1"><span className="text-sm opacity-70">Vorname</span>
                <input className={T.inp} value={draft.vorname||""} onChange={(e)=>setDraft({ ...draft, vorname: e.target.value })}/>
              </label>
              <label className="grid gap-1"><span className="text-sm opacity-70">Nachname</span>
                <input className={T.inp} value={draft.nachname||""} onChange={(e)=>setDraft({ ...draft, nachname: e.target.value })}/>
              </label>
              <label className="grid gap-1"><span className="text-sm opacity-70">Kolonne</span>
                <select className={T.inp} value={draft.kolonne_id || ""} onChange={(e)=>setDraft({ ...draft, kolonne_id: e.target.value })}>
                  <option value="">– keine –</option>
                  {kolonnen.map((k:any)=><option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1"><span className="text-sm opacity-70">Status</span>
                <select className={T.inp} value={draft.active ? "1" : "0"} onChange={(e)=>setDraft({ ...draft, active: e.target.value === "1" })}>
                  <option value="1">aktiv</option><option value="0">inaktiv</option>
                </select>
              </label>
              <label className="grid gap-1"><span className="text-sm opacity-70">Neuer PIN (optional)</span>
                <input className={T.inp + " tracking-widest"} value={draft.pin || ""} onChange={(e)=>setDraft({ ...draft, pin: e.target.value.replace(/\D/g,"").slice(0,4) })} placeholder="••••" inputMode="numeric"/>
              </label>
            </div>
            <div className="flex gap-2">
              <button className={T.btn} onClick={save}>Speichern</button>
              <button className={T.btn} onClick={cancel}>Abbrechen</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ----------------------------- Admin UI --------------------------- */
export default function AdminClient() {
  const sb = useMemo(() => supabase(), []);
  const [msg, setMsg] = useState<string | null>(null);

  // Stammdaten
  const [kolonnen, setKolonnen] = useState<any[]>([]);
  const [mitarbeiter, setMitarbeiter] = useState<any[]>([]);
  const [online, setOnline] = useState<any[]>([]);

  // Baustelle anlegen (kompakt)
  const [bName, setBName] = useState("");
  const [bAdr, setBAdr] = useState("");
  const [bPlz, setBPlz] = useState("");
  const [bOrt, setBOrt] = useState("");
  const [bProjekt, setBProjekt] = useState("");
  const [bKunde, setBKunde] = useState("");
  const [bDurch, setBDurch] = useState<number | "">("");
  const [bRhythm, setBRhythm] = useState<number | "">("");
  const [bStart, setBStart] = useState(todayISO());
  const [showStart, setShowStart] = useState(false);
  const [loading, setLoading] = useState(false);

  // Stunden-Widget
  const [sumFrom, setSumFrom] = useState(addDaysISO(todayISO(), -30));
  const [sumTo, setSumTo] = useState(todayISO());
  const [sumTotal, setSumTotal] = useState<number>(0);
  const [sumPerSite, setSumPerSite] = useState<Array<{ baustelle_id:string; name:string; nummer:string|null; ma_std:number }>>([]);

  // <<< neu: Generator-UI
  const [genDays, setGenDays] = useState<number>(60);
  // >>> end neu

  /* ---------- Loader ---------- */
  async function loadKolonnen() {
    const { data } = await sb.from("kolonne").select("id, name").order("name");
    setKolonnen(data || []);
  }
  async function loadMitarbeiter() {
    const { data } = await sb
      .from("mitarbeiter")
      .select("id, name, vorname, nachname, user_id, kolonne_id, active, pin_plain")
      .order("name");
    setMitarbeiter(data || []);
  }
  async function loadHours() {
    try {
      const resp = await fetch(`/api/admin/stats/hours?from=${encodeURIComponent(sumFrom)}&to=${encodeURIComponent(sumTo)}`);
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Fehler beim Laden der Stunden.");
      setSumTotal(js.total || 0);
      setSumPerSite(js.perSite || []);
    } catch (e:any) {
      setMsg(e?.message || String(e));
    }
  }

  useEffect(() => { loadKolonnen(); loadMitarbeiter(); }, []);
  useEffect(() => { loadHours(); /* eslint-disable-next-line */ }, [sumFrom, sumTo]);

  // Presence lesen
  useEffect(() => {
    const key = "admin-" + Math.random().toString(36).slice(2, 10);
    const ch = sb.channel("presence:ma", { config: { presence: { key } } });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, any[]>;
      const metas:any[] = []; Object.values(state).forEach(arr=>arr.forEach(m=>metas.push(m)));
      setOnline(metas.map((m)=>({ name: m.name ?? "Unbekannt", user_id: m.user_id ?? null, kolonne_id: m.kolonne_id ?? null, at: m.at ?? null })));
    });
    ch.subscribe();
    const tick = setInterval(()=> ch.track({ at: new Date().toISOString(), role: "admin" }), 25_000);
    return ()=> { clearInterval(tick); sb.removeChannel(ch); };
  }, [sb]);

  /* ---------- Actions ---------- */
  async function createKolonne(e: React.FormEvent) {
    e.preventDefault();
    const name = prompt("Name der Kolonne (z. B. A):", "")?.trim();
    if (!name) return;
    const { error } = await sb.from("kolonne").insert({ name });
    if (error) { setMsg("Fehler: " + error.message); return; }
    setMsg("Kolonne angelegt."); await loadKolonnen();
  }

  async function createBaustelle(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null); setLoading(true);
    try {
      // mit .select('id') damit wir die ID für den Generator haben
      const ins = await sb.from("baustelle").insert({
        name: bName.trim(),
        adresse: bAdr.trim() || null,
        plz: bPlz.trim() || null,
        ort: bOrt.trim() || null,
        projekt_nr: bProjekt.trim() || null,
        kunden_nr: bKunde.trim() || null,
        durchgaenge: bDurch === "" || bDurch == null ? null : Number(bDurch),
        rhythm_days: bRhythm === "" || bRhythm == null ? null : Number(bRhythm),
        start_date: bStart,
        aktiv: true,
      }).select("id").single();

      if (ins.error) throw ins.error;

      // Formular resetten
      setBName(""); setBAdr(""); setBPlz(""); setBOrt("");
      setBProjekt(""); setBKunde(""); setBDurch(""); setBRhythm("");
      setBStart(todayISO()); setShowStart(false);

      setMsg("Baustelle angelegt.");

      // <<< neu: falls Rhythmus & Starttermin gesetzt -> fragen & Turnus erzeugen
      const siteId = String(ins.data?.id || "");
      const rhythmOk = typeof bRhythm === "number" && bRhythm > 0;
      const startOk = !!bStart;

      if (siteId && rhythmOk && startOk) {
        const want = confirm("Rhythmus erkannt. Soll jetzt automatisch der nächste geplante Einsatz erzeugt werden?");
        if (want) {
          const resp = await fetch(`/api/admin/einsaetze/generate?site=${encodeURIComponent(siteId)}&daysForward=${genDays}`);
          const js = await resp.json();
          if (!resp.ok) throw new Error(js?.error || "Generator-Fehler");
          setMsg(`Turnus erzeugt: ${js.created?.length || 0} Einsatz(e) hinzugefügt.`);
        }
      }
      // >>> end neu
    } catch (err:any) { setMsg("Fehler: " + (err.message || String(err))); }
    finally { setLoading(false); }
  }

  /* ---------------------------- UI ------------------------------- */
  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Admin · Kolonnenplanung</h1>
      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}

      {/* <<< neu: Turnus erzeugen / auffüllen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Turnus erzeugen / auffüllen</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">
            <span className={T.lbl}>Zeitraum vorwärts (Tage)</span>
            <input type="number" min={1} max={180} className={T.inp} value={genDays} onChange={(e)=>setGenDays(Math.max(1, Math.min(180, parseInt(e.target.value||"60", 10))))}/>
          </label>
          <button
            className={T.btn}
            type="button"
            onClick={async ()=> {
              try {
                const resp = await fetch(`/api/admin/einsaetze/generate?daysForward=${genDays}`);
                const js = await resp.json();
                if (!resp.ok) throw new Error(js?.error || "Fehler beim Generieren.");
                setMsg(`Erstellt: ${js.created?.length || 0}, übersprungen: ${js.skipped?.length || 0}`);
              } catch(e:any) {
                setMsg(e?.message || String(e));
              }
            }}
          >
            Für alle aktiven Baustellen erzeugen
          </button>
        </div>
        <p className="text-xs opacity-70 mt-2">
          Erzeugt pro Baustelle genau den nächsten geplanten Einsatz auf Basis von <code>last erledigt</code> → <code>start_date</code> → <code>heute</code> und <code>rhythm_days</code>.
          Bereits offene/geplante Einsätze werden nicht dupliziert.
        </p>
      </section>
      {/* >>> end neu */}

      {/* Kolonne anlegen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Kolonne anlegen</h2>
        <button className={T.btn} onClick={createKolonne}>Kolonne anlegen</button>
        {!!kolonnen.length && <div className="text-xs mt-2 opacity-80">Vorhandene Kolonnen: {kolonnen.map((k:any)=>k.name).join(", ")}</div>}
      </section>

      {/* Mitarbeiter anlegen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Mitarbeiter anlegen</h2>
        <MitarbeiterForm kolonnen={kolonnen} onCreated={async ()=>{ setMsg("Mitarbeiter angelegt/aktualisiert."); await loadMitarbeiter(); }}/>
      </section>

      {/* Mitarbeiter verwalten */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Mitarbeiter verwalten</h2>
        <MitarbeiterList items={mitarbeiter} kolonnen={kolonnen} online={online} setMsg={setMsg} onReload={loadMitarbeiter}/>
      </section>

      {/* Baustelle anlegen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Baustelle anlegen</h2>
        <form onSubmit={createBaustelle} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1"><span className={T.lbl}>Name*</span>
            <input required className={T.inp} value={bName} onChange={(e)=>setBName(e.target.value)}/>
          </label>
          <label className="grid gap-1"><span className={T.lbl}>Adresse</span>
            <input className={T.inp} value={bAdr} onChange={(e)=>setBAdr(e.target.value)}/>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1"><span className={T.lbl}>PLZ</span>
              <input className={T.inp} value={bPlz} onChange={(e)=>setBPlz(e.target.value)}/>
            </label>
            <label className="grid gap-1"><span className={T.lbl}>Ort</span>
              <input className={T.inp} value={bOrt} onChange={(e)=>setBOrt(e.target.value)} placeholder="z. B. Essen / Düsseldorf …"/>
            </label>
          </div>
          <div className="grid gap-1">
            <span className={T.lbl}>Starttermin (letzte Bearbeitung)</span>
            {!showStart ? (
              <button type="button" className={T.btn} onClick={()=>setShowStart(true)} title="Starttermin setzen">Starttermin setzen</button>
            ) : (
              <div className="flex items-center gap-2">
                <input className={T.inp} type="date" value={bStart} onChange={(e)=>setBStart(e.target.value)}/>
                <button type="button" className={T.btn} onClick={()=>setShowStart(false)}>Fertig</button>
                <button type="button" className={T.btn} onClick={()=>setBStart(todayISO())}>Heute</button>
              </div>
            )}
            <span className="text-xs opacity-70">Vergangenheit oder Zukunft erlaubt.</span>
          </div>
          <label className="grid gap-1"><span className={T.lbl}>Projekt-Nr.</span>
            <input className={T.inp} value={bProjekt} onChange={(e)=>setBProjekt(e.target.value)} placeholder="z. B. P-2025-001"/>
          </label>
          <label className="grid gap-1"><span className={T.lbl}>Kunden-Nr.</span>
            <input className={T.inp} value={bKunde} onChange={(e)=>setBKunde(e.target.value)} placeholder="z. B. K-4711"/>
          </label>
          <label className="grid gap-1"><span className={T.lbl}>Durchgänge (Jahr)</span>
            <input className={T.inp} type="number" min={0} value={bDurch} onChange={(e)=>setBDurch(e.target.value===""?"":Number(e.target.value))}/>
          </label>
          <label className="grid gap-1"><span className={T.lbl}>Rhythmus</span>
            <select className={T.inp} value={bRhythm} onChange={(e)=>{ const v=e.target.value; setBRhythm(v===""?"":parseInt(v,10)); }}>
              <option value="">— kein Rhythmus —</option>
              <option value="14">alle 14 Tage</option>
              <option value="21">alle 21 Tage</option>
              <option value="28">alle 28 Tage</option>
            </select>
          </label>
          <div className="md:col-span-3">
            <button className={T.btn} disabled={loading} type="submit">{loading ? "Speichere…" : "Baustelle anlegen"}</button>
          </div>
        </form>
      </section>

      {/* Stundenübersicht */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Stundenübersicht</h2>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="grid gap-1">
            <span className={T.lbl}>Von</span>
            <input type="date" className={T.inp} value={sumFrom} onChange={(e)=>setSumFrom(e.target.value)}/>
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Bis</span>
            <input type="date" className={T.inp} value={sumTo} onChange={(e)=>setSumTo(e.target.value)}/>
          </label>
          <button className={T.btn} onClick={loadHours}>Aktualisieren</button>
          <div className="ml-auto text-sm">
            Gesamt: <strong>{sumTotal.toFixed(2)} MA-Std</strong>
          </div>
        </div>
        {sumPerSite.length === 0 ? (
          <div className="text-sm opacity-70">Keine Daten im Zeitraum.</div>
        ) : (
          <ul className="text-sm divide-y rounded border bg-white">
            {sumPerSite.map((s)=>(
              <li key={s.baustelle_id} className="p-2 flex items-center justify-between">
                <div>{s.nummer ? `${s.nummer} · ` : ""}{s.name}</div>
                <div className="font-mono">{s.ma_std.toFixed(2)} h</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
