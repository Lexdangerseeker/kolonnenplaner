import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { getCrewSize, setCrewSize, getCrewName, setCrewName } from "@/lib/crewSize";

/** --- helpers --- */
function todayISO(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function nowHM(){const d=new Date();return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;}
function addDaysISO(iso:string,n:number){const d=new Date(`${iso}T00:00:00`);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
function daysBetween(aISO:string,bISO:string){const a=new Date(`${aISO}T00:00:00`).getTime();const b=new Date(`${bISO}T00:00:00`).getTime();return Math.round((b-a)/86400000);}
function fmtDE(iso?:string|null){if(!iso) return "-";const [y,m,d]=String(iso).split("-");return `${d}.${m}.${y}`;}

/** --- types --- */
type SessionUser = { nachname: string } | null;
type BaustelleOut = {
  baustelle_id: string; nummer: number|null; name: string|null;
  adresse: string|null; plz: string|null; ort: string|null;
  projekt_nr: string|null; kunden_nr: string|null;
  letzter_durchgang?: string|null; erster_durchgang?: string|null;
  rhythmus_tage: number|null; naechster_faellig_am: string|null; ueberfaellig_tage: number;
  durchgaenge_gesamt: number; sum_schnitt_m3_total: number;
  work: { rs:number; hs:number; ss:number; bp:number; grau:number; l:number; wk:number; m:number };
  arbeitstage: string[];
};
type PrioInfo = { enabled:boolean; date:string|null; time:string|null; note?:string|null };
type PrioMap = Record<string, PrioInfo>;
type LockInfo = { baustelle_id: string; locked_by: string; locked_by_user?: string|null; locked_at: string; expires_at: string };

/** --- UI mini --- */
function Badge({ label, value }: { label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1 border rounded px-2 py-0.5 bg-white text-[11px]">
      <span>{label}</span>
      <span className="font-mono">{value ?? 0}</span>
    </span>
  );
}

/** --- Kolonnen-Einstellungen (Name + GrÃ¶ÃŸe) --- */
function CrewSettingsGate(){
  const [open,setOpen]=useState(false);
  const [mounted,setMounted]=useState(false);
  const [size,setSize]=useState<number>(2);
  const [name,setName]=useState<string>("");

  useEffect(()=>{
    setMounted(true);
    try{
      const s = getCrewSize() ?? 2;
      const n = getCrewName() ?? "";
      setSize(s);
      setName(n);
      if(!n || !s) setOpen(true);
    }catch{}
  },[]);

  function save(){
    setCrewSize(Math.max(1, Math.floor(size||1)));
    setCrewName(name?.trim() || "Kolonne");
    setOpen(false);
  }

  return (
    <div className="rounded border p-3 bg-white">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm">
          <span className="opacity-70">Kolonne:</span>{" "}
          <strong>{mounted ? (name || "Kolonne") : "â€“"}</strong>
          <span className="opacity-70 ml-3">GrÃ¶ÃŸe:</span>{" "}
          <strong>{mounted ? size : 2}</strong>
        </div>
        {mounted && !open && (
          <button className="border rounded px-2 py-1 text-xs" onClick={()=>setOpen(true)}>Ã„ndern</button>
        )}
      </div>
      {mounted && open && (
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          <label className="grid gap-1">
            <span className="text-xs">Kolonnen-Name</span>
            <input className="border rounded px-2 py-1" value={name} onChange={e=>setName(e.target.value)} placeholder="z. B. Kolonne A" />
          </label>
          <label className="grid gap-1">
            <span className="text-xs">KolonnengrÃ¶ÃŸe</span>
            <input type="number" min={1} className="border rounded px-2 py-1" value={size} onChange={e=>setSize(Math.max(1,parseInt(e.target.value||"1",10)))} />
          </label>
          <div className="sm:col-span-2 flex gap-2">
            <button className="border rounded px-3 py-1 text-sm" onClick={save}>Speichern</button>
            <button className="border rounded px-3 py-1 text-sm" onClick={()=>setOpen(false)}>Abbrechen</button>
          </div>
        </div>
      )}
    </div>
  );
}
/** --- Durchgang-Formular --- */
function DurchgangForm({ baustelle, onClose, onSaved }:{ baustelle:BaustelleOut; onClose:()=>void; onSaved:()=>void; }){
  const today=todayISO();
  const [datum,setDatum]=useState<string>(today);
  const [von,setVon]=useState<string>("07:30");
  const [bis,setBis]=useState<string>(nowHM());
  const [pause,setPause]=useState<number>(0);
  const [m3,setM3]=useState<string>("0");
  const [crew,setCrew]=useState<number>(getCrewSize() ?? 2);
  const [rs,setRS]=useState(false),[hs,setHS]=useState(false),[ss,setSS]=useState(false),[bp,setBP]=useState(false);
  const [grau,setGrau]=useState(false),[l,setL]=useState(false),[wk,setWK]=useState(false),[m,setM]=useState(false);
  const [rhythmus,setRhythmus]=useState<number>(baustelle.rhythmus_tage ?? 21);
  const [nextMan,setNextMan]=useState<string>("");
  const [busy,setBusy]=useState(false); const [err,setErr]=useState<string|null>(null);
  const nextAuto=useMemo(()=>!datum||!Number.isFinite(rhythmus)?"":addDaysISO(datum,rhythmus),[datum,rhythmus]);
  function endeJetzt(){ setBis(nowHM()); }
  async function save(e:React.FormEvent){ e.preventDefault(); setErr(null);
    if (baustelle.arbeitstage?.includes(datum)) { setErr("FÃ¼r dieses Datum wurde bereits ein Durchgang erfasst."); return; }
    setBusy(true);
    try{
      const r=await fetch("/api/ma/einsatz/erledigt",{method:"POST",headers:{ "Content-Type":"application/json"},
        body:JSON.stringify({
          baustelle_id: baustelle.baustelle_id, datum, time_von: von, time_bis: bis, pause_min: Number(pause||0),
          schnittgut_m3: parseFloat(m3||"0"),
          work_rs: rs, work_hs: hs, work_ss: ss, work_bp: bp, work_grau: grau, work_l: l, work_wk: wk, work_muell: m,
          rhythmus_tage: Number(rhythmus||0)||null, next_manual: nextMan||null,
          crew_size: Math.max(1, Number(crew||1)),
        })
      });
      const js=await r.json(); if(!r.ok) throw new Error(js?.error||"Speichern fehlgeschlagen");
      onSaved(); onClose();
    }catch(e:any){ setErr(e?.message||String(e)); } finally{ setBusy(false); }
  }
  return (
    <form onSubmit={save} className="mt-3 grid lg:grid-cols-6 gap-2 p-3 rounded-lg border bg-white">
      <div className="lg:col-span-6 font-semibold">Pflegedurchgang erfassen</div>
      <label className="grid gap-1"><span className="text-xs">Durchgangs-Datum</span><input type="date" className="border rounded px-2 py-1" value={datum} onChange={e=>setDatum(e.target.value)} /></label>
      <label className="grid gap-1"><span className="text-xs">Von</span><input type="time" className="border rounded px-2 py-1" value={von} onChange={e=>setVon(e.target.value)} /></label>
      <label className="grid gap-1"><span className="text-xs">Bis</span><div className="flex gap-2"><input type="time" className="border rounded px-2 py-1 flex-1" value={bis} onChange={e=>setBis(e.target.value)} /><button type="button" className="border rounded px-2 py-1 text-xs" onClick={endeJetzt}>Ende jetzt</button></div></label>
      <label className="grid gap-1"><span className="text-xs">Pause (Min)</span><input type="number" min={0} className="border rounded px-2 py-1" value={pause} onChange={e=>setPause(parseInt(e.target.value||"0",10))} /></label>
      <label className="grid gap-1"><span className="text-xs">Entsorgung (mÂ³)</span><input type="number" step={0.01} min={0} className="border rounded px-2 py-1" value={m3} onChange={e=>setM3(e.target.value)} /></label>
      <label className="grid gap-1"><span className="text-xs">Menge der Mitarbeiter</span><input type="number" min={1} className="border rounded px-2 py-1" value={crew} onChange={e=>setCrew(Math.max(1,parseInt(e.target.value||"1",10)))} /></label>
      <div className="lg:col-span-6 grid sm:grid-cols-2 gap-2">
        <div className="grid gap-1"><span className="text-xs">NÃ¤chster Termin (Vorschlag)</span><input className="border rounded px-2 py-1 bg-black/5" value={nextAuto} readOnly /></div>
        <label className="grid gap-1"><span className="text-xs">NÃ¤chster Termin (optional manuell)</span><input type="date" className="border rounded px-2 py-1" value={nextMan} onChange={e=>setNextMan(e.target.value)} /></label>
      </div>
      <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={rs} onChange={e=>setRS(e.target.checked)} /> RS</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={hs} onChange={e=>setHS(e.target.checked)} /> HS</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={ss} onChange={e=>setSS(e.target.checked)} /> SS</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={bp} onChange={e=>setBP(e.target.checked)} /> BP</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={grau} onChange={e=>setGrau(e.target.checked)} /> Grau</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={l} onChange={e=>setL(e.target.checked)} /> L</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={wk} onChange={e=>setWK(e.target.checked)} /> WK</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={m} onChange={e=>setM(e.target.checked)} /> M</label>
      </div>
      {err && <div className="lg:col-span-6 text-xs text-red-600">{err}</div>}
      <div className="lg:col-span-6 flex gap-2">
        <button className="border rounded px-3 py-1 text-sm" type="submit" disabled={busy}>{busy?"Speichertâ€¦":"Erledigt speichern"}</button>
        <button className="border rounded px-3 py-1 text-sm" type="button" onClick={onClose}>Abbrechen</button>
      </div>
    </form>
  );
}

/** --- PRIO-Editor --- */
function PrioEditor({
  id, defaultDate, state,
  upsert, clear, close
}: {
  id: string;
  defaultDate: string;
  state?: PrioInfo;
  upsert: (id: string, patch: Partial<PrioInfo>) => void;
  clear: (id: string) => void;
  close: () => void;
}) {
  const pr = state;
  return (
    <div className="mt-3 p-3 border rounded-md bg-white grid sm:grid-cols-5 gap-2 text-sm">
      <label className="inline-flex items-center gap-2 sm:col-span-5">
        <input
          type="checkbox"
          checked={!!pr?.enabled}
          onChange={(e) => {
            const enabled = e.target.checked;
            if (!enabled) return clear(id);
            upsert(id, { enabled: true, date: pr?.date ?? defaultDate, time: pr?.time ?? "07:30" });
          }}
        />
        <span>Prio aktivieren</span>
      </label>

      <label className="grid gap-1">
        <span className="text-xs">Prio-Datum</span>
        <input
          type="date"
          className="border rounded px-2 py-1"
          value={(pr?.date || defaultDate) as string}
          onChange={(e) => upsert(id, { date: e.target.value, enabled: true })}
        />
      </label>

      <label className="grid gap-1">
        <span className="text-xs">Wunsch-Uhrzeit</span>
        <input
          type="time"
          className="border rounded px-2 py-1"
          value={pr?.time || "07:30"}
          onChange={(e) => upsert(id, { time: e.target.value, enabled: true })}
        />
      </label>

      <label className="sm:col-span-3 grid gap-1">
        <span className="text-xs">Hinweis (optional)</span>
        <input
          className="border rounded px-2 py-1"
          placeholder="z. B. Kunde wÃ¼nscht 09:00"
          value={pr?.note || ""}
          onChange={(e) => upsert(id, { note: e.target.value, enabled: true })}
        />
      </label>

      <div className="sm:col-span-5 flex gap-2">
        <button className="border rounded px-3 py-1" onClick={close}>SchlieÃŸen</button>
        {!!pr?.enabled && (
          <button className="border rounded px-3 py-1" onClick={() => clear(id)} title="Prio entfernen">Prio lÃ¶schen</button>
        )}
      </div>
    </div>
  );
}

/** --- Seite DurchgÃ¤nge inkl. Lock + PRIO --- */
export default function Durchgaenge(){
  const [user,setUser]=useState<SessionUser>(null);
  const [items,setItems]=useState<BaustelleOut[]>([]);
  const [err,setErr]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);

  const [showDurchgang,setShowDurchgang]=useState<Record<string,boolean>>({});
  const [showPrioPanel,setShowPrioPanel]=useState<Record<string,boolean>>({});

  const [prio,setPrio]=useState<PrioMap>({});
  const [locks,setLocks]=useState<Record<string,LockInfo>>({});
  const heartbeats=useRef<Record<string,any>>({});

  // Heartbeats beim Unmount stoppen
  useEffect(() => () => {
    const map = heartbeats.current || {};
    Object.keys(map).forEach(k => { try { clearInterval(map[k]); } catch {} });
    heartbeats.current = {};
  }, []);

  const today=todayISO(); const from=useMemo(()=>addDaysISO(today,-180),[today]); const to=today;

  // PRIO aus/in localStorage
  const LS_KEY="durchgaenge_prio_v1";
  useEffect(()=>{ try{ const raw=localStorage.getItem(LS_KEY); if(raw) setPrio(JSON.parse(raw)); }catch{} },[]);
  useEffect(()=>{ try{ localStorage.setItem(LS_KEY, JSON.stringify(prio)); }catch{} },[prio]);

  const upsertPrio=(id:string,patch:Partial<PrioInfo>)=>{
    setPrio(p=>{ const cur:PrioInfo=p[id]||{enabled:false,date:null,time:null,note:null}; return ({...p,[id]:{...cur,...patch}}); });
  };
  const clearPrio=(id:string)=>{
    setPrio(p=>{ const c={...p}; delete c[id]; return c; });
  };

  async function fetchSession(){ try{ const r=await fetch("/api/ma/session",{cache:"no-store"}); const js=await r.json(); setUser(r.ok?js?.user||null:null);}catch{ setUser(null);} }
  async function load(){
    setErr(null); setBusy(true);
    try{
      const u=new URLSearchParams({ from,to,_t:String(Date.now()) });
      const r=await fetch(`/api/admin/statistik/baustellen?${u.toString()}`,{cache:"no-store"});
      const js=await r.json(); if(!r.ok) throw new Error(js?.error||"Laden fehlgeschlagen.");
      const arr:(BaustelleOut[]) = (js.items||[]).map((it:any)=>({ ...it, arbeitstage:Array.isArray(it.arbeitstage)?[...it.arbeitstage].sort():[] }));
      setItems(arr);
      if (arr.length){
        const ids=arr.map(x=>x.baustelle_id).join(",");
        const lr=await fetch(`/api/locks/list?ids=${encodeURIComponent(ids)}`,{cache:"no-store"});
        const ljs=await lr.json(); const map:Record<string,LockInfo>={}; for (const it of (ljs.items||[])) map[it.baustelle_id]=it;
        setLocks(map);
      } else setLocks({});
    }catch(e:any){ setErr(e?.message||String(e)); setItems([]); } finally{ setBusy(false); }
  }
  useEffect(()=>{ fetchSession(); const t=setTimeout(()=>load(),100); return ()=>clearTimeout(t); },[]);

  // Lock-Helpers
  const myCrew = getCrewName() || "Kolonne";
  const myUser = user?.nachname || "";

  async function claim(baustelle_id:string){
    const r=await fetch("/api/locks/claim",{ method:"POST", headers:{ "Content-Type":"application/json" },
      body: JSON.stringify({ baustelle_id, locked_by: myCrew, locked_by_user: myUser, ttl_sec: 1800 })
    });
    await r.json();
    await refreshLock(baustelle_id);
    startHeartbeat(baustelle_id);
  }
  async function release(baustelle_id:string){
    clearHeartbeat(baustelle_id);
    await fetch("/api/locks/release",{ method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ baustelle_id }) });
    setLocks(prev=>{ const c={...prev}; delete c[baustelle_id]; return c; });
  }
  async function refreshLock(baustelle_id:string){
    try{ const r=await fetch(`/api/locks/list?ids=${baustelle_id}`,{cache:"no-store"}); const js=await r.json();
      const it=(js.items||[])[0]; setLocks(prev=>({ ...prev, ...(it?{[baustelle_id]:it}:{}) }));
    }catch{}
  }
  function startHeartbeat(baustelle_id:string){ clearHeartbeat(baustelle_id); heartbeats.current[baustelle_id]=setInterval(()=>claim(baustelle_id), 60000); }
  function clearHeartbeat(baustelle_id:string){ const t=heartbeats.current[baustelle_id]; if (t){ clearInterval(t); delete heartbeats.current[baustelle_id]; } }

  // Global: Polling alle 15s
  useEffect(()=>{
    const iv=setInterval(async ()=>{
      if (!items.length) return;
      const ids=items.map(x=>x.baustelle_id).join(",");
      const r=await fetch(`/api/locks/list?ids=${encodeURIComponent(ids)}`,{cache:"no-store"});
      const js=await r.json(); const map:Record<string,LockInfo>={}; for (const it of (js.items||[])) map[it.baustelle_id]=it;
      setLocks(map);
    }, 15000);
    return ()=>clearInterval(iv);
  },[items.length]);

  // PRIO-Logik
  const isPrioToday=(it:BaustelleOut)=>{
    const p=prio[it.baustelle_id]; const target=p?.date||it.naechster_faellig_am; return !!(p?.enabled&&target===today);
  };
  function groupRank(it:BaustelleOut){
    if(isPrioToday(it)) return 0;          // PRIO-heute ganz oben
    if(it.ueberfaellig_tage>0) return 1;   // rot
    const d=it.naechster_faellig_am?daysBetween(today,it.naechster_faellig_am):9999;
    return (d>=0&&d<=4)?2:3;               // gelb, sonst grÃ¼n
  }
  const sorted=useMemo(()=>{ const a=[...items];
    a.sort((A,B)=>{ const ra=groupRank(A),rb=groupRank(B); if(ra!==rb) return ra-rb;
      // innerhalb gleicher Gruppe: Datum asc; bei Prio: Uhrzeit asc
      if (ra===0){ const pA=prio[A.baustelle_id], pB=prio[B.baustelle_id];
        const dA=(pA?.date||A.naechster_faellig_am||today) as string; const dB=(pB?.date||B.naechster_faellig_am||today) as string;
        if (dA!==dB) return dA.localeCompare(dB);
        const tA=pA?.time||"00:00"; const tB=pB?.time||"00:00"; return tA.localeCompare(tB);
      }
      const dA=A.naechster_faellig_am||"9999-12-31", dB=B.naechster_faellig_am||"9999-12-31"; return dA.localeCompare(dB);
    }); return a; },[items,prio,today]);

  function colorFor(it:BaustelleOut){
    if (isPrioToday(it)) return "border-fuchsia-600 bg-fuchsia-50 animate-[blink_1s_ease-in-out_infinite]";
    if (it.ueberfaellig_tage>0) return "border-red-500 bg-red-50";
    const d=it.naechster_faellig_am?daysBetween(today,it.naechster_faellig_am):9999;
    if (d<=4) return "border-yellow-500 bg-yellow-50";
    return "border-green-500 bg-green-50";
  }

  const BlinkStyle=()=> <style>{`@keyframes blink { 50% { opacity:.35; } }`}</style>;

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-4">
      <BlinkStyle />
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">DurchgÃ¤nge</h1>
        <nav className="text-sm flex items-center gap-3">
          {user ? (<><span className="opacity-70">Angemeldet: <strong>{user.nachname}</strong></span><Link className="underline" href="/arbeitszeiten">â†’ Arbeitstag</Link></>) : (<Link className="underline" href="/arbeitszeiten">Anmelden (Arbeitstag)</Link>)}
          <Link className="underline" href="/einsaetzeMH">MA-Ansicht</Link>
          <Link className="underline" href="/admin">Admin</Link>
        </nav>
      </header>

      {/* Kolonnen-Name & GrÃ¶ÃŸe */}
      <CrewSettingsGate />

      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}

      <section className="rounded-xl border p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button className="border rounded px-3 py-1 text-sm" onClick={load} disabled={busy}>{busy?"LÃ¤dtâ€¦":"Aktualisieren"}</button>
            <div className="text-xs opacity-70">Zeitraum: {fmtDE(from)} â€“ {fmtDE(to)}</div>
          </div>
        </div>

        {!sorted.length ? (
          <div className="text-sm opacity-70">Keine passenden Baustellen gefunden.</div>
        ) : (
          <ul className="grid gap-3">
            {sorted.map((it)=>{
              const last = (it.letzter_durchgang ?? (it.arbeitstage?.length ? it.arbeitstage[it.arbeitstage.length-1] : null));
              const wrapCls=`rounded-lg border-2 ${colorFor(it)} p-3`;
              const lock = locks[it.baustelle_id];
              const lockedByMe = lock && lock.locked_by === (getCrewName() || "Kolonne");
              const locked = !!lock && !lockedByMe;
              const pr = prio[it.baustelle_id];
              const isPrio = !!pr?.enabled;
              const prioTime = pr?.time || null;
              const prioDate = pr?.date || it.naechster_faellig_am || null;

              return (
                <li key={it.baustelle_id} className={wrapCls}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate flex items-center gap-2">
                        {it.nummer != null ? `${it.nummer} Â· ` : ""}{it.name || "-"}
                        {isPrio && (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${isPrioToday(it) ? "border-fuchsia-600" : "border-fuchsia-400"} bg-white`}>
                            PRIO{prioTime ? ` ${prioTime}` : ""}
                          </span>
                        )}
                        {lock && (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${lockedByMe?"border-blue-500":"border-orange-500"} bg-white`}>
                            Belegt von {lock.locked_by}{lock.locked_by_user?` (${lock.locked_by_user})`:""}
                          </span>
                        )}
                      </div>
                      <div className="text-xs opacity-80 truncate">
                        {it.adresse ? `${it.adresse}, ` : ""}{it.plz || ""} {it.ort || ""}
                      </div>

                      <div className="text-xs mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        <span>Letzter: <strong>{fmtDE(last)}</strong></span>
                        <span>Rhythmus: <strong>{it.rhythmus_tage ?? 21} Tage</strong></span>
                        <span>NÃ¤chster: <strong>{fmtDE(it.naechster_faellig_am)}</strong></span>
                        <span>Prio-Datum: <strong>{fmtDE(prioDate)}</strong></span>
                        <span>Entsorgung gesamt: <strong>{Number(it.sum_schnitt_m3_total || 0).toFixed(2)}</strong></span>
                        {(it as any).sum_mannstunden_total != null || (it as any).sum_stunden_total != null ? (
                          <span>Gesamtstunden: <strong>{Number((((it as any).sum_mannstunden_total ?? (it as any).sum_stunden_total) || 0)).toFixed(2)}</strong></span>
                        ) : null}
                        {it.ueberfaellig_tage > 0 ? (
                          <span className="text-red-700 font-semibold">ÃœberfÃ¤llig: {it.ueberfaellig_tage} Tage</span>
                        ) : (<span className="text-green-700">im Rhythmus</span>)}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                        <Badge label="RS" value={it.work.rs} />
                        <Badge label="HS" value={it.work.hs} />
                        <Badge label="SS" value={it.work.ss} />
                        <Badge label="BP" value={it.work.bp} />
                        <Badge label="Grau" value={it.work.grau} />
                        <Badge label="L" value={it.work.l} />
                        <Badge label="WK" value={it.work.wk} />
                        <Badge label="M" value={it.work.m} />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0 items-end">
                      {/* X = belegen/freigeben */}
                      <button
                        className={"border rounded px-2 py-1 text-xs " + (locked?"opacity-50 cursor-not-allowed":"")}
                        title={locked ? `Belegt von ${lock?.locked_by}` : (lockedByMe ? "Freigeben" : "Belegen")}
                        onClick={async ()=>{
                          if (locked) return;
                          if (lockedByMe) await release(it.baustelle_id);
                          else await claim(it.baustelle_id);
                        }}
                      >
                        âœ•
                      </button>

                      <div className="flex flex-col gap-2">
                        <button
                          className="border rounded px-2 py-1 text-xs"
                          onClick={()=>{ if(!locked || lockedByMe){ setShowDurchgang(p=>({...p,[it.baustelle_id]:!p[it.baustelle_id]})); if(!lockedByMe) claim(it.baustelle_id); }}}
                          title="Pflegedurchgang erfassen"
                          disabled={locked && !lockedByMe}
                        >
                          {showDurchgang[it.baustelle_id] ? "Durchgang schlieÃŸen" : "Durchgang erfassen"}
                        </button>

                        {/* PRIO Ã¶ffnen/schlieÃŸen */}
                        <button
                          className={`border rounded px-2 py-1 text-xs ${isPrio ? "border-fuchsia-500" : ""}`}
                          onClick={()=>setShowPrioPanel(p=>({...p,[it.baustelle_id]:!p[it.baustelle_id]}))}
                          title="Prio-Termin einstellen"
                        >
                          {showPrioPanel[it.baustelle_id] ? "Prio schlieÃŸen" : (isPrio ? "Prio Ã¤ndern" : "Prio setzen")}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* PRIO Panel */}
                  {showPrioPanel[it.baustelle_id] && (
                    <PrioEditor
                      id={it.baustelle_id}
                      defaultDate={it.naechster_faellig_am || today}
                      state={prio[it.baustelle_id]}
                      upsert={upsertPrio}
                      clear={clearPrio}
                      close={()=>setShowPrioPanel(p=>({...p,[it.baustelle_id]:false}))}
                    />
                  )}

                  {/* Durchgang-Formular */}
                  {showDurchgang[it.baustelle_id] && (
                    <DurchgangForm
                      baustelle={it}
                      onClose={()=>{ setShowDurchgang(p=>({...p,[it.baustelle_id]:false})); release(it.baustelle_id); }}
                      onSaved={()=>{ release(it.baustelle_id); load(); }}
                    />
                  )}
                </li>
              );})}
          </ul>
        )}
      </section>

      {/* Blink-Keyframes */}
      <style>{`@keyframes blink { 50% { opacity:.35; } }`}</style>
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
