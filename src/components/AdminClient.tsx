// src/components/AdminClient.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseBrowser';

function normalizeTime(s: string, fallback = '07:00') {
  if (!s) return fallback;
  let t = String(s).trim().toLowerCase();

  // Erlaubt 17,30 / 17.30 / 17-30 / 1730
  t = t.replace(',', ':').replace('.', ':').replace(/\s+/g, '');
  t = t.replace(/^(\d{1,2})[-â€“](\d{1,2})$/, '$1:$2');
  const m = t.match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return fallback;

  let hh = Math.min(23, parseInt(m[1], 10));
  let mm = Math.min(59, parseInt(m[2], 10));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
function Badge({ label, val }: { label: string; val?: number }) {
  const n = typeof val === 'number' ? val : 0;
  return (
    <span
      className={
        `inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ` +
        (n ? '' : 'opacity-50')
      }
      title={`${label}: ${n}`}
    >
      <span className="font-semibold">{label}</span>
      <span>{n}</span>
    </span>
  );
}
// nachher (korrekt)
.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')

/* ====== Import (CSV/XLSX) â€“ liest Datum/KÃ¼rzel-Paare aus deiner Datei ====== */
const DEFAULT_YEAR = 2025;              // Jahr ergÃ¤nzen, wenn im CSV nur "dd.mm." steht
const DEFAULT_TIME_VON = '07:00';
const DEFAULT_TIME_BIS = '17:30';
const DEFAULT_CREW = 2;

/** Header vereinheitlichen (de -> snake_case) */
function normHeader(s: any) {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/Ã¤/g, 'ae').replace(/Ã¶/g, 'oe').replace(/Ã¼/g, 'ue')
    .replace(/[^a-z0-9_]/g, '');
}

/** Trennzeichen erkennen: Tab vs ; vs , */
function detectDelimiter(headerLine: string) {
  const sc = (headerLine.match(/;/g) || []).length;
  const cm = (headerLine.match(/,/g) || []).length;
  const tb = (headerLine.match(/\t/g) || []).length;
  return tb > sc && tb > cm ? '\t' : (sc >= cm ? ';' : ',');
}

/** CSV sehr robust zerlegen (mit Quote-Handling) */
function parseCSV(text: string): any[] {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim().length > 0);
  if (!lines.length) return [];
  const delim = detectDelimiter(lines[0]);

  const split = (line: string) => {
    const out: string[] = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (q && line[i + 1] === '"') { cur += '"'; i++; }
        else q = !q;
      } else if (ch === delim && !q) {
        out.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out.map(s => s.trim());
  };

  const headers = split(lines[0]).map(h => normHeader(h));
  return lines.slice(1).map(l => {
    const cols = split(l);
    const row: any = {};
    headers.forEach((h, i) => row[h] = cols[i] ?? '');
    return row;
  });
}

/** Deutsche Monatsnamen -> Zahl */
const MONATS_MAP: Record<string, number> = {
  jan:1, januar:1,
  feb:2, februar:2,
mrz: 3, maerz: 3, 'märz': 3, marz: 3,
  apr:4, april:4,
  mai:5,
  jun:6, juni:6,
  jul:7, juli:7,
  aug:8, august:8,
  sep:9, sept:9, september:9,
  okt:10, oktober:10,
  nov:11, november:11,
  dez:12, dezember:12,
};

/** â€ž22.01.2025â€œ, â€ž07.03.â€œ, â€ž20. Maiâ€œ, â€ž14. Aprâ€œ, â€¦ -> YYYY-MM-DD */
function parseGermanDate(input: string, fallbackYear = DEFAULT_YEAR): string | null {
  if (!input) return null;
  let s = String(input).trim()
    .replace(/\s+/g, ' ')
    .replace(/[,;]/g, '')
    .replace(/\.{2,}/g, '.');

  // MonatswÃ¶rter in Zahl ersetzen (z.B. "20. Mai" -> "20. 5")
  const parts = s.split(' ');
  if (parts.length >= 2) {
    const mTxt = parts[1].toLowerCase().replace(/\./g, '');
    if (MONATS_MAP[mTxt]) {
      const d = parseInt(parts[0].replace(/\D/g, ''), 10);
      const m = MONATS_MAP[mTxt];
      const y = parts[2] ? parseInt(parts[2], 10) : fallbackYear;
      if (d >= 1 && d <= 31) {
        const mm = String(m).padStart(2, '0');
        const dd = String(d).padStart(2, '0');
        return `${y}-${mm}-${dd}`;
      }
    }
  }

  // dd.mm. / dd.mm.yy / dd.mm.yyyy
  const dm = s.match(/^(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?$/);
  if (dm) {
    const d = parseInt(dm[1], 10);
    const m = parseInt(dm[2], 10);
    let y = dm[3] ? parseInt(dm[3], 10) : fallbackYear;
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

/** KÃ¼rzel-Text -> work_* Flags (synonyme inkl.) */
function flagsFromText(text: string) {
  const t = (text || '')
    .toUpperCase()
    .replace(/[.;:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = t.split(/[\/, ]+/).filter(Boolean);
  const has = (needle: string) => tokens.includes(needle);

  const f: any = {
    work_rs: false,  // Rasenschnitt
    work_hs: false,  // Heckenschnitt
    work_ss: false,  // Strauchschnitt
    work_bp: false,  // Beetpflege
    work_grau: false,// GrauflÃ¤chenpflege (GP)
    work_l: false,   // Laub
    work_wk: false,  // Wildkraut/Unkraut (UK/WK/FS)
    work_muell: false, // MÃ¼ll
  };

  // Synonyme
  if (has('RS')) f.work_rs = true;
  if (has('HS')) f.work_hs = true;
  if (has('SS')) f.work_ss = true;
  if (has('BP')) f.work_bp = true;

  if (has('GP') || has('GR') || has('GRAU')) f.work_grau = true;
  if (has('L') || has('LAUB')) f.work_l = true;

  // UK (Unkraut), WK (Wildkraut), FS (Freischneider) -> auf work_wk mappen
  if (has('UK') || has('WK') || has('FS')) f.work_wk = true;

  if (has('M') || has('MUELL') || has('MÃœLL') || has('MULL')) f.work_muell = true;

  return f;
}

type ImportBlockProps = {
  kolonnen: any[];
  onAfterImport?: () => void;
};

export function ImportBlock({ kolonnen, onAfterImport }: ImportBlockProps) {
  const sb = useMemo(() => supabase(), []);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Einstellungen fÃ¼r neu anzulegende EinsÃ¤tze (falls nur Datum/KÃ¼rzel vorliegt)
  const [kolonneId, setKolonneId] = useState<string>('');
const [timeVon, setTimeVon] = useState(DEFAULT_TIME_VON);
const [timeBis, setTimeBis] = useState(DEFAULT_TIME_BIS);
const [crew,    setCrew]    = useState<number>(DEFAULT_CREW);


 useEffect(() => {
    if (!kolonneId && kolonnen?.[0]?.id) setKolonneId(kolonnen[0].id);
  }, [kolonnen, kolonneId]);

  async function handleFile(file: File) {
    setBusy(true);
    setMsg('Import lÃ¤uft â€¦');
    try {
      // 1) Datei einlesen
      let rows: any[] = [];
      if (file.name.toLowerCase().endsWith('.csv')) {
        const text = await file.text();
        rows = parseCSV(text);
      } else if (file.name.toLowerCase().endsWith('.xlsx')) {
        const XLSX = await import('xlsx');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        rows = rows.map((r: any) => {
          const o: any = {};
          Object.keys(r).forEach(k => { o[normHeader(k)] = r[k]; });
          return o;
        });
      } else {
        throw new Error('Bitte CSV oder XLSX verwenden.');
      }

      if (!rows.length) throw new Error('Keine Zeilen gefunden.');

      // 2) Spalten-Mapping aus deiner Datei
      //    (wir akzeptieren mehrere Schreibweisen)
      const getStr = (r: any, keys: string[], def: string | null = null) => {
        for (const k of keys) {
          if (r[k] != null && String(r[k]).trim() !== '') return String(r[k]).trim();
        }
        return def;
      };
      const getInt = (r: any, keys: string[], def: number | null = null) => {
        const s = getStr(r, keys);
        if (s == null) return def;
        const n = parseInt(s.replace(/[^\d-]/g, ''), 10);
        return isNaN(n) ? def : n;
      };

      // 3) Baustellen vorbereiten (key = projekt_nr)
const upserts = rows.map(r => {
  // Rhythmus optional erlauben (leer -> null)
  const rhRaw = (r.rhythmus ?? r.rhythm_days ?? '').toString().trim();
  const rhythm_days = rhRaw === '' ? null : Number(rhRaw);

  // Startdatum robust (deutsche Schreibweisen zulassen)
  const startRaw   = (r.datum ?? r.start_date ?? '').toString().trim();
  const start_date = parseGermanDate(startRaw) || new Date().toISOString().slice(0,10);

  return {
    projekt_nr:  (r.projektnummer ?? r.projekt_nr ?? '').toString().trim(),
    kunden_nr:   (r.kundennummer  ?? r.kunden_nr  ?? '').toString().trim(),
    name:        (r.name ?? '').toString().trim(),
    adresse:     (r.adresse ?? '').toString().trim(),
    plz:         (r.plz ?? '').toString().trim(),
    ort:         (r.ort ?? '').toString().trim(), // kein Default mehr

    rhythm_days,  // <-- hier landet null oder eine Zahl
    start_date,

    // Menge/DurchgÃ¤nge optional
    durchgaenge:
      (r.menge ?? r.durchgaenge) !== undefined &&
      String(r.menge ?? r.durchgaenge).trim() !== ''
        ? Number(r.menge ?? r.durchgaenge)
        : null,

    aktiv: String(r.aktiv ?? 'true').toLowerCase() !== 'false',
  };
}).filter(b => b.projekt_nr && b.name);

// 4) Baustellen upsert (SchlÃ¼ssel: projekt_nr)
const { data: savedBaus, error: bErr } = await sb
  .from('baustelle')
  .upsert(upserts, { onConflict: 'projekt_nr' })  // <â€” NICHT "baus", sondern "upserts"
  .select('id, projekt_nr');
if (bErr) throw bErr;

      const idByProjekt = new Map<string, string>();
      (savedBaus || []).forEach((b: any) => idByProjekt.set(b.projekt_nr, b.id));

      // 5) Datum/KÃ¼rzel-Paare einsammeln -> EinsÃ¤tze anlegen
      //    (wir suchen alle Spalten die mit â€ždatumâ€œ bzw. â€žkuerzelâ€œ beginnen)
      const einsatzRows: any[] = [];
      for (const r of rows) {
        const projekt_nr = getStr(r, ['projektnummer', 'projekt', 'projekt_nr', 'pn'], '');
        const baustelle_id = projekt_nr ? idByProjekt.get(projekt_nr) : null;
        if (!baustelle_id) continue;

        // alle â€ždatum*â€œ-Keys finden und passende â€žkuerzel*â€œ nehmen
        const keys = Object.keys(r);
        const dKeys = keys.filter(k => k.startsWith('datum'));
        for (const dk of dKeys) {
          const rawDate = String(r[dk] ?? '').trim();
          if (!rawDate) continue;
          const iso = parseGermanDate(rawDate, DEFAULT_YEAR);
          if (!iso) continue;

          // passender KÃ¼rzel-Key: datum, datum_2 -> kuerzel, kuerzel_2
          const suffix = dk.slice('datum'.length); // '' | '_2' | '_3' ...
          const kzKey = ('kuerzel' + suffix);
          const txt = String(r[kzKey] ?? '').trim();

          const flags = flagsFromText(txt);

       const safeVon = normalizeTime(timeVon, DEFAULT_TIME_VON);
const safeBis = normalizeTime(timeBis, DEFAULT_TIME_BIS);
// optional: Schutz, falls bis <= von (sonst Trigger-Fehler)
if (safeBis <= safeVon) {
  // hier entweder warnen oder 15 Min. draufschlagen
  // return setMsg('Zeit "bis" muss nach "von" liegen.');
}

einsatzRows.push({
  baustelle_id,
  kolonne_id: kolonneId || null,
  datum: iso,
  time_von: safeVon,
  time_bis: safeBis,
  crew_size: crew,
  status: 'geplant',
  ...flags,
});

        }
      }

// Batch-Upsert (Duplikate Ã¼berspringen)
let inserted = 0;
for (let i = 0; i < einsatzRows.length; i += 500) {
  const chunk = einsatzRows.slice(i, i + 500);
  if (!chunk.length) continue;

  const { error: eErr, count } = await sb
    .from('einsatz')
    .upsert(chunk, {
      onConflict: 'baustelle_id,datum,time_von',
      ignoreDuplicates: true,   // <-- wichtig
      count: 'exact',
    });

  if (eErr) throw eErr;
  inserted += count ?? 0;       // nur neue zÃ¤hlen
}


      setMsg(`Import OK: ${savedBaus?.length ?? 0} Baustelle(n), ${inserted} Einsatz/EintrÃ¤ge angelegt.`);
      onAfterImport?.();
    } catch (e: any) {
      setMsg(`Fehler: ${e?.message || String(e)}`);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <section className="rounded-xl border p-4 mb-6">
      <h2 className="font-semibold mb-3">Import (CSV/XLSX) â€“ mit Datum/KÃ¼rzel-Paaren</h2>

      <div className="text-xs mb-3 opacity-80">
        BenÃ¶tigte Spalten (Beispiele/Varianten ok):<br/>
        <code>Projektnummer, Kundennummer, Name, Adresse, Menge, PLZ, Ort, Rhythmus, Datum, KÃ¼rzel, Datum_2, KÃ¼rzel_2, â€¦</code><br/>
        Datumsformen wie <em>22.01.</em>, <em>14.04.2025</em>, <em>20. Mai</em>, <em>07. Mrz</em> werden erkannt.
        KÃ¼rzel: RS, HS, SS, BP, GP (GrauflÃ¤chen), L (Laub), UK/WK/FS â†’ Unkraut/Wildkraut, M/MÃ¼ll.
      </div>

      <div className="flex flex-col md:flex-row md:items-end gap-3">
        <div>
          <label className="block text-sm mb-1">Datei</label>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }}
            disabled={busy}
          />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <label className="grid gap-1">
            <span className="text-sm">Kolonne (Standard)</span>
            <select disabled={busy} value={kolonneId} onChange={e => setKolonneId(e.target.value)}>
              {kolonnen.map((k: any) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Zeit von</span>
            <input disabled={busy} type="time" value={timeVon} onChange={e => setTimeVon(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Zeit bis</span>
            <input disabled={busy} type="time" value={timeBis} onChange={e => setTimeBis(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Crew</span>
            <input disabled={busy} type="number" min={1} max={50} value={crew}
                   onChange={e => setCrew(parseInt(e.target.value || '1'))} />
          </label>
        </div>
      </div>

      {msg && <div className="mt-3 text-sm">{msg}</div>}
    </section>
  );
}

/* ----------------------------- Helpers ----------------------------- */
const T = {
  box: 'rounded-xl border p-4',
  lbl: 'text-sm font-medium',
  inp: 'border rounded px-2 py-1',
  btn: 'border rounded px-3 py-1 hover:bg-black/5',
};

function times(): string[] {
  const out: string[] = [];
  for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m += 15) out.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`);
  return out;
}
function todayISO(){ const d=new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10); }
function addDaysISO(iso: string, days: number){ const d=new Date(iso); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); }

/* --------------------------- Types (loose) -------------------------- */
type B = any; // Baustelle â€“ locker getippt, um Build-Fehler zu vermeiden
type K = any; // Kolonne

/* --------------------------- Admin Component ------------------------ */
export default function AdminClient(){
  const sb = useMemo(()=>supabase(),[]);

  /* Stammdaten */
  const [bausAktiv,setBausAktiv] = useState<B[]>([]);
  const [bausArchiv,setBausArchiv] = useState<B[]>([]);
  const [kolonnen,setKolonnen] = useState<K[]>([]);

  /* Form: neue Baustelle */
  const [bName,setBName] = useState('');
  const [bAdr,setBAdr] = useState('');
  const [bPlz,setBPlz] = useState('');
  const [bOrt,setBOrt] = useState(''); // â† kein Default "MÃ¼lheim â€¦" mehr
  const [bProjekt,setBProjekt] = useState('');
  const [bKunde,setBKunde] = useState('');
  const [bDurch,setBDurch] = useState<number | ''>('');
  const [bRhythm,setBRhythm] = useState<number | ''>(''); // leer erlaubt
  const [bStart,setBStart] = useState(todayISO());
  const [showStart, setShowStart] = useState(false);


  /* Form: neue Kolonne */
  const [kName,setKName] = useState('');

  /* Generator */
  const [gBaustelleId,setGBaustelleId] = useState('');
  const [gKolonneId,setGKolonneId] = useState('');
  const [gRhythm,setGRhythm] = useState(14);
  const [gStart,setGStart] = useState(todayISO());
  const [gEnd,setGEnd] = useState(addDaysISO(todayISO(),90));
  const [gVon,setGVon] = useState('07:00');
  const [gBis,setGBis] = useState('17:30');
  const [gCrew,setGCrew] = useState(2);
  const gDauer = useMemo(()=>{
    const [vh,vm]=gVon.split(':').map(Number); const [bh,bm]=gBis.split(':').map(Number);
    const mins=(bh*60+bm)-(vh*60+vm); const h=Math.max(mins,0)/60; return Math.round(h*4)/4;
  },[gVon,gBis]);

  /* Inline-Edit fÃ¼r Baustelle */
  const [editId,setEditId] = useState<string|null>(null);
  const [editData,setEditData] = useState<Record<string,any>>({});

  /* Statistiken (Summe work_* pro Baustelle) */
  type Stat = { rs:number; hs:number; ss:number; bp:number; grau:number; l:number; wk:number; muell:number };
  const [stats,setStats] = useState<Record<string,Stat>>({});

  const [msg,setMsg] = useState<string| null>(null);
  const [loading,setLoading] = useState(false);

  /* ------------------------- Loader ------------------------- */
  async function loadBaustellen(){
    const { data, error } = await sb
      .from('baustelle')
      .select('id, nummer, name, adresse, plz, ort, aktiv, projekt_nr, kunden_nr, durchgaenge, rhythm_days, start_date')
      .order('nummer', { ascending: true });
    if(error){ console.error(error); return; }
    const akt=(data||[]).filter(b=>b.aktiv!==false);
    const arc=(data||[]).filter(b=>b.aktiv===false);
    setBausAktiv(akt); setBausArchiv(arc);
    if(!gBaustelleId && akt[0]?.id) setGBaustelleId(akt[0].id);
  }

  async function loadKolonnen(){
    const { data, error } = await sb.from('kolonne').select('id,name').order('name');
    if(!error) { setKolonnen(data||[]); if(!gKolonneId && data?.[0]?.id) setGKolonneId(data[0].id); }
  }

  async function loadStats(){
    // nur Flags laden und im Client summieren
    const { data, error } = await sb
      .from('einsatz')
      .select('baustelle_id, work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell');
    if(error){ console.warn('stats load', error.message); setStats({}); return; }
    const acc: Record<string,Stat> = {};
    (data||[]).forEach((r:any)=>{
      const id=r.baustelle_id; if(!id) return;
      if(!acc[id]) acc[id] = { rs:0, hs:0, ss:0, bp:0, grau:0, l:0, wk:0, muell:0 };
      acc[id].rs   += r.work_rs   ? 1 : 0;
      acc[id].hs   += r.work_hs   ? 1 : 0;
      acc[id].ss   += r.work_ss   ? 1 : 0;
      acc[id].bp   += r.work_bp   ? 1 : 0;
      acc[id].grau += r.work_grau ? 1 : 0;
      acc[id].l    += r.work_l    ? 1 : 0;
      acc[id].wk   += r.work_wk   ? 1 : 0;
      acc[id].muell+= r.work_muell? 1 : 0;
    });
    setStats(acc);
  }

  useEffect(()=>{ loadBaustellen(); loadKolonnen(); loadStats(); },[]);

  /* ---------------------- Actions: Baustelle ---------------------- */
  async function createBaustelle(e: React.FormEvent){
    e.preventDefault(); setMsg(null); setLoading(true);
    try{
      const { error } = await sb.from('baustelle').insert({
  name: bName.trim(),
  adresse: bAdr.trim() || null,
  plz: bPlz.trim() || null,
  ort: bOrt.trim() || null,
  projekt_nr: bProjekt.trim() || null,
  kunden_nr: bKunde.trim() || null,
  durchgaenge: bDurch === '' || bDurch == null ? null : Number(bDurch),
  rhythm_days: bRhythm === '' || bRhythm == null ? null : Number(bRhythm),
  start_date: bStart,
  aktiv: true,
});

      if(error) throw error;
      setBName(''); setBAdr(''); setBPlz(''); setBOrt('');
      setBProjekt(''); setBKunde(''); setBDurch(''); setBRhythm(14); setBStart(todayISO());
      await loadBaustellen();
      setMsg('Baustelle angelegt.');
    }catch(err:any){ setMsg('Fehler: '+(err.message||String(err))); }
    finally{ setLoading(false); }
  }


// NEU
async function toggleAktiv(id: string) {
  setMsg(null);

  // Beispiel-Implementierung â€“ passe an deine Logik an:
  // 1) aktuellen aktiv-Status holen (falls du ihn invertieren willst)
  const sel = await sb.from('baustelle').select('aktiv').eq('id', id).single();
  if (sel.error) { setMsg('Fehler: ' + sel.error.message); return; }
  const newVal = !sel.data?.aktiv;

  // 2) aktiv umschalten
  const upd = await sb.from('baustelle').update({ aktiv: newVal }).eq('id', id);
  if (upd.error) { setMsg('Fehler: ' + upd.error.message); return; }

  await loadBaustellen();
  setMsg(newVal ? 'Reaktiviert.' : 'Archiviert.');
}
    const { error } = await sb.from('baustelle').update({ aktiv: !b.aktiv }).eq('id', b.id);
    if(!error){ await loadBaustellen(); }
  }

  function startEdit(b:id){ setEditId(b.id); setEditData({ ...b }); }
  function cancelEdit(){ setEditId(null); setEditData({}); }
  async function saveEdit(){
    if(!editId) return;
const payload = {
  name:        editData.name?.trim() || null,
  adresse:     editData.adresse?.trim() || null,
  plz:         editData.plz?.trim() || null,
  ort:         editData.ort?.trim() || null,
  projekt_nr:  editData.projekt_nr?.trim() || null,
  kunden_nr:   editData.kunden_nr?.trim() || null,
  durchgaenge:
    editData.durchgaenge === '' || editData.durchgaenge == null
      ? null
      : Number(editData.durchgaenge),
  rhythm_days:
    editData.rhythm_days === '' || editData.rhythm_days == null
      ? null
      : Number(editData.rhythm_days),
  start_date:  editData.start_date || null,
};

    const { error } = await sb.from('baustelle').update(payload).eq('id', editId);
    if(!error){ setEditId(null); setEditData({}); await loadBaustellen(); setMsg('Ã„nderungen gespeichert.'); }
  

}
  /* ---------------------- Actions: Kolonne ----------------------- */
  async function createKolonne(e: React.FormEvent){
    e.preventDefault(); setMsg(null);
    const name = kName.trim(); if(!name) return;
    const { error } = await sb.from('kolonne').insert({ name });
    if(!error){ setKName(''); await loadKolonnen(); setMsg('Kolonne angelegt.'); }
  }async function hardDeleteBaustelle(id: string) {
  if (!confirm('Wirklich endgÃ¼ltig lÃ¶schen? Alle EinsÃ¤tze dieser Baustelle werden mit gelÃ¶scht.')) return;
  setMsg(null);
  // erst EinsÃ¤tze, dann Baustelle
  const eDel = await sb.from('einsatz').delete().eq('baustelle_id', id);
  if (eDel.error) { setMsg('Fehler beim LÃ¶schen der EinsÃ¤tze: ' + eDel.error.message); return; }

  const bDel = await sb.from('baustelle').delete().eq('id', id);
  if (bDel.error) { setMsg('Fehler beim LÃ¶schen der Baustelle: ' + bDel.error.message); return; }

  await loadBaustellen();
  setMsg('EndgÃ¼ltig gelÃ¶scht.');
}



/* -------------------- Actions: Serie erzeugen ------------------- */
async function handleGenerate(e: React.FormEvent) {
  e.preventDefault();
  setMsg(null);
  setLoading(true);

  try {
    if (!gBaustelleId) throw new Error('Bitte eine Baustelle wÃ¤hlen.');
    if (!gKolonneId) throw new Error('Bitte eine Kolonne wÃ¤hlen.');
    if (!gStart || !gEnd) throw new Error('Bitte Start- und Enddatum setzen.');

    const start = new Date(gStart);
    const end   = new Date(gEnd);
    if (isNaN(start.valueOf()) || isNaN(end.valueOf())) {
      throw new Error('UngÃ¼ltiges Datum.');
    }
    if (start > end) throw new Error('Startdatum liegt nach dem Enddatum.');

    // Zeiten prÃ¼fen (z. B. 07:00 und 17:30)
    const [vh, vm] = gVon.split(':').map(Number);
    const [bh, bm] = gBis.split(':').map(Number);
    const vonMin = vh * 60 + vm;
    const bisMin = bh * 60 + bm;
    if (bisMin <= vonMin) throw new Error('Zeit â€žBisâ€œ muss nach â€žVonâ€œ liegen.');

    // Serie aufbauen (alle gRhythm Tage)
    const rows: any[] = [];
    const limit = 1000; // Sicherheitsbremse
    let steps = 0;

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + gRhythm)) {
      const iso = d.toISOString().slice(0, 10);
      rows.push({
        baustelle_id: gBaustelleId,
        kolonne_id: gKolonneId,
        datum: iso,
        time_von: gVon,
        time_bis: gBis,
        crew_size: gCrew,
        status: 'geplant',
        // die work_* Flags bleiben fÃ¼r Serien leer/false
      });
      steps++;
      if (steps >= limit) break;
    }

    if (!rows.length) {
      throw new Error('Es fÃ¤llt kein Datum in den gewÃ¤hlten Zeitraum.');
    }

    // Batch-Insert (groÃŸe Serien stÃ¼ckeln)
    let inserted = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const { error, count } = await sb.from('einsatz').insert(chunk, { count: 'exact' });
      if (error) throw error;
      inserted += count ?? chunk.length;
    }

    setMsg(`Serie erzeugt: ${inserted} EinsÃ¤tze angelegt.`);
    // optional: Reloads
    await loadStats();
  } catch (err: any) {
    setMsg('Fehler: ' + (err?.message || String(err)));
    console.error(err);
  } finally {
    setLoading(false);
  }
}


  /* ---------------------------- UI ------------------------------- */
  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Admin Â· Kolonnenplanung</h1>

      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}

      {/* Stammdaten: Kolonne anlegen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Kolonne anlegen</h2>
        <form onSubmit={createKolonne} className="flex gap-2 items-end flex-wrap">
          <label className="grid gap-1">
            <span className={T.lbl}>Name</span>
            <input className={T.inp} value={kName} onChange={e=>setKName(e.target.value)} placeholder="z. B. A" />
          </label>
          <button className={T.btn} type="submit">Kolonne anlegen</button>
        </form>
        {!!kolonnen.length && (
          <div className="text-xs mt-2 opacity-80">Vorhandene Kolonnen: {kolonnen.map((k:any)=>k.name).join(', ')}</div>
        )}
      </section>

      {/* Stammdaten: Baustelle anlegen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Baustelle anlegen</h2>
        <form onSubmit={createBaustelle} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1">
            <span className={T.lbl}>Name*</span>
            <input required className={T.inp} value={bName} onChange={e=>setBName(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Adresse</span>
            <input className={T.inp} value={bAdr} onChange={e=>setBAdr(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className={T.lbl}>PLZ</span>
              <input className={T.inp} value={bPlz} onChange={e=>setBPlz(e.target.value)} />
            </label>
            <label className="grid gap-1">
              <span className={T.lbl}>Ort</span>
              <input className={T.inp} value={bOrt} onChange={e=>setBOrt(e.target.value)} placeholder="z. B. Essen / DÃ¼sseldorf â€¦" />
            </label>
          </div>
{/* Starttermin (optional, darf Vergangenheit/Zukunft sein) */}
<div className="grid gap-1">
  <span className={T.lbl}>Starttermin</span>

  {!showStart ? (
    <button
      type="button"
      className={T.btn}
      onClick={() => setShowStart(true)}
      title="Starttermin setzen"
    >
      Starttermin setzen
    </button>
  ) : (
    <div className="flex items-center gap-2">
      <input
        className={T.inp}
        type="date"
        value={bStart}
        onChange={(e) => setBStart(e.target.value)}
        // KEIN min/max -> Vergangenheit & Zukunft erlaubt
      />
      <button
        type="button"
        className={T.btn}
        onClick={() => setShowStart(false)}
        title="Starttermin verbergen"
      >
        Fertig
      </button>
      <button
        type="button"
        className={T.btn}
        onClick={() => setBStart(todayISO())}
        title="Auf heute setzen"
      >
        Heute
      </button>
    </div>
  )}

  <span className="text-xs opacity-70">
    Du kannst ein Datum in der Vergangenheit oder Zukunft wÃ¤hlen.
  </span>
</div>

          <label className="grid gap-1">
            <span className={T.lbl}>Projekt-Nr.</span>
            <input className={T.inp} value={bProjekt} onChange={e=>setBProjekt(e.target.value)} placeholder="z. B. P-2025-001" />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Kunden-Nr.</span>
            <input className={T.inp} value={bKunde} onChange={e=>setBKunde(e.target.value)} placeholder="z. B. K-4711" />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>DurchgÃ¤nge (Jahr)</span>
            <input className={T.inp} type="number" min={0} value={bDurch} onChange={e=>setBDurch(e.target.value===''?'':Number(e.target.value))} />
          </label>

        <label className="grid gap-1">
  <span className={T.lbl}>Rhythmus</span>
  <select
  className={T.inp}
  value={bRhythm}
  onChange={e => {
    const v = e.target.value;                   // string
    setBRhythm(v === '' ? '' : parseInt(v, 10)); // '' bleibt '', Zahl wird number
  }}
>
  <option value="">â€” kein Rhythmus â€”</option>
  <option value="14">alle 14 Tage</option>
  <option value="21">alle 21 Tage</option>
  <option value="28">alle 28 Tage</option>
</select>

</label>


          <div className="md:col-span-3">
            <button className={T.btn} disabled={loading} type="submit">{loading?'Speichereâ€¦':'Baustelle anlegen'}</button>
          </div>
        </form>
      </section>

      {/* Ãœbersicht aktive Baustellen */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Baustellen (aktiv)</h2>
        {bausAktiv.length===0 ? (
          <div className="text-sm opacity-70">Keine aktiven Baustellen.</div>
        ) : (
          <ul className="divide-y">
            {bausAktiv.map((b: any)=>{
              const st = stats[b.id]||{rs:0,hs:0,ss:0,bp:0,grau:0,l:0,wk:0,muell:0};
              const editing = editId===b.id;
              return (
                <li key={b.id} className="py-3">
                  {!editing ? (
                    <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="font-medium">{b.idnummer? `${b.idnummer} Â· `:''}{bid.name}</div>
                        <div className="text-xs opacity-80">
                          {bid.adresse || ''} {bid.plz||''} {bid.ort||''}
                          {(bid.projekt_nr||bid.kunden_nr) && <> Â· PN: {b.projekt_nr||'â€”'} Â· KN: {b.kunden_nr||'â€”'}</>}
                          {typeof b.durchgaenge==='number' && ` Â· DurchgÃ¤nge/Jahr: ${b.durchgaenge}`}
                        </div>
                        <div className="text-xs mt-1 flex gap-2 flex-wrap">
                          <Badge label="RS" val={st.rs} />
                          <Badge label="HS" val={st.hs} />
                          <Badge label="SS" val={st.ss} />
                          <Badge label="BP" val={st.bp} />
                          <Badge label="Grau" val={st.grau} />
                          <Badge label="L" val={st.l} />
                          <Badge label="WK" val={st.wk} />
                          <Badge label="M" val={st.muell} />
                        </div>
                      </div>
                      <div className="flex gap-2 mt-2 md:mt-0">
                        <button className={T.btn} onClick={()=>startEdit(b.id)}>Bearbeiten</button>
                        <button className={T.btn} onClick={()=>toggleAktiv(b.id)}}>Archivieren</button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid md:grid-cols-3 gap-2">
                      <input className={T.inp} value={editData.name||''} onChange={e=>setEditData({...editData,name:e.target.value})} />
                      <input className={T.inp} value={editData.adresse||''} onChange={e=>setEditData({...editData,adresse:e.target.value})} />
                      <div className="grid grid-cols-2 gap-2">
                        <input className={T.inp} value={editData.plz||''} onChange={e=>setEditData({...editData,plz:e.target.value})} />
                        <input className={T.inp} value={editData.ort||''} onChange={e=>setEditData({...editData,ort:e.target.value})} />
                      </div>
                      <input className={T.inp} placeholder="Projekt-Nr" value={editData.projekt_nr||''} onChange={e=>setEditData({...editData,projekt_nr:e.target.value})} />
                      <input className={T.inp} placeholder="Kunden-Nr" value={editData.kunden_nr||''} onChange={e=>setEditData({...editData,kunden_nr:e.target.value})} />
                      <input className={T.inp} type="number" placeholder="DurchgÃ¤nge" value={editData.durchgaenge??''} onChange={e=>setEditData({...editData,durchgaenge:e.target.value===''?'':Number(e.target.value)})} />
                    <select
  className={T.inp}
  value={editData.rhythm_days ?? ''}          // nutzt die Edit-Daten
  onChange={e => {
    const v = e.target.value;
    setEditData({
      ...editData,
      rhythm_days: v === '' ? null : parseInt(v, 10), // leer -> null
    });
  }}
>
  <option value="">â€” kein Rhythmus â€”</option>
  <option value="14">alle 14 Tage</option>
  <option value="21">alle 21 Tage</option>
  <option value="28">alle 28 Tage</option>
</select>


                      <input className={T.inp} type="date" value={editData.start_date||todayISO()} onChange={e=>setEditData({...editData,start_date:e.target.value})} />
                      <div className="md:col-span-3 flex gap-2">
                        <button className={T.btn} onClick={saveEdit}>Speichern</button>
                        <button className={T.btn} onClick={cancelEdit}>Abbrechen</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

     
{/* Archivierte Baustellen */}
<section className={T.box}>
  <h2 className="font-semibold mb-3">Baustellen (archiviert)</h2>
  {bausArchiv.length === 0 ? (
    <div className="text-sm opacity-70">Keine archivierten Baustellen.</div>
  ) : (
    <ul className="space-y-3">
      {bausArchiv.map((bid:any)=> (
        <li key={b.id} className="relative rounded border p-3 pr-40 pb-12">
          {/* Inhalt links oben */}
          <div>
            <div className="font-medium">
              {b.nummer ? `${b.nummer} Â· ` : ''}{b.name}
            </div>
            <div className="text-xs opacity-80">
              PN: {b.projekt_nr || 'â€”'} Â· KN: {b.kunden_nr || 'â€”'}
            </div>
          </div>

          {/* Buttons unten rechts (fixiert) */}
          <div className="absolute bottom-3 right-3 flex gap-2">
            <button
              className={T.btn}
              onClick={()=>toggleAktiv(b.id)}
              title="Baustelle reaktivieren"
            >
              Reaktivieren
            </button>
            <button
              className={T.btn + ' text-red-600'}
              onClick={()=>hardDeleteBaustelle(b.id)}
              title="EndgÃ¼ltig lÃ¶schen"
            >
              EndgÃ¼ltig lÃ¶schen
            </button>
          </div>
        </li>
      ))}
    </ul>
  )}
</section>



      {/* Serien-Erzeugung */}
      <section className={T.box}>
        <h2 className="font-semibold mb-3">Serie erzeugen</h2>
        <form onSubmit={handleGenerate} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1">
            <span className={T.lbl}>Baustelle</span>
            <select className={T.inp} value={gBaustelleId} onChange={e=>setGBaustelleId(e.target.value)}>
              {[...bausAktiv].map((b:any)=> (
                <option key={b.id} value={b.id}>
                  {b.nummer? `${b.nummer} Â· `:''}{b.name}{b.projekt_nr?` Â· PN:${b.projekt_nr}`:''}{b.kunden_nr?` Â· KN:${b.kunden_nr}`:''}
                </option>
              ))}
            </select>
          </label>

<div className="flex gap-2">
  <button className={T.btn} onClick={()=>toggleAktiv(b.id)}>Reaktivieren</button>
  <button
    className={T.btn + ' text-red-600'}
    onClick={()=>hardDeleteBaustelle(b.id)}
    title="EndgÃ¼ltig lÃ¶schen (inkl. aller EinsÃ¤tze)"
  >
    EndgÃ¼ltig lÃ¶schen
  </button>
</div>

<button className={T.btn} onClick={()=>hardDeleteBaustelle(b.id)}>EndgÃ¼ltig lÃ¶schen</button>

          <label className="grid gap-1">
            <span className={T.lbl}>Kolonne</span>
            <select className={T.inp} value={gKolonneId} onChange={e=>setGKolonneId(e.target.value)}>
              {kolonnen.map((k:any)=> <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Rhythmus</span>
            <select className={T.inp} value={gRhythm} onChange={e=>setGRhythm(parseInt(e.target.value))}>
              <option value={14}>alle 14 Tage</option>
              <option value={21}>alle 21 Tage</option>
              <option value={28}>alle 28 Tage</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Start</span>
            <input className={T.inp} type="date" value={gStart} onChange={e=>setGStart(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Bis</span>
            <input className={T.inp} type="date" value={gEnd} onChange={e=>setGEnd(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className={T.lbl}>Von</span>
              <select className={T.inp} value={gVon} onChange={e=>setGVon(e.target.value)}>
                {times().map(t=> <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className={T.lbl}>Bis</span>
              <select className={T.inp} value={gBis} onChange={e=>setGBis(e.target.value)}>
                {times().map(t=> <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
          <label className="grid gap-1">
            <span className={T.lbl}>Crew</span>
            <input className={T.inp} type="number" min={1} max={50} value={gCrew} onChange={e=>setGCrew(parseInt(e.target.value||'1'))} />
          </label>
          <div className="md:col-span-3 text-sm opacity-80">Dauer (auto): <strong>{gDauer.toFixed(2)} h</strong> Â· Mitarbeiterstunden: <strong>{(gDauer*gCrew).toFixed(2)} h</strong></div>
          <div className="md:col-span-3">
            <button className={T.btn} disabled={loading} type="submit">{loading? 'Erzeugeâ€¦' : 'Serie erzeugen'}</button>
          </div>
        </form>
      </section>

      {/* Import-Block */}
      <ImportBlock kolonnen={kolonnen} onAfterImport={loadBaustellen} />
    </main>
  );
}

