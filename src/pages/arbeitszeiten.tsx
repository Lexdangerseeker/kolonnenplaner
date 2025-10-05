import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

/* ---------- kleine Helfer ---------- */
function todayISO() { const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10); }
function nowHM() { const d = new Date(); return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`; }
function addDaysISO(iso: string, n: number) { const d = new Date(iso); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); }

function ensureDeviceCookie(name = "ma_device") {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (m) return decodeURIComponent(m[1]);
  const id = Math.random().toString(36).slice(2, 10);
  const expires = new Date(Date.now() + 365*24*3600*1000).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(id)}; Path=/; Expires=${expires}`;
  return id;
}

/** Einheitlicher Fetch fÃ¼r MA-APIs: sendet Cookie, x-ma-device, no-cache + Cache-Buster */
async function maFetch(input: string, init: RequestInit = {}) {
  const device = ensureDeviceCookie();
  const url = input.includes("?") ? `${input}&t=${Date.now()}` : `${input}?t=${Date.now()}`;
  return fetch(url, {
    credentials: "include",
    headers: {
      "cache-control": "no-cache",
      "x-ma-device": device,
      ...(init.headers || {}),
    },
    ...init,
  });
}
/* ----------------------------------- */
//
// === Arbeitszeiten: Format + Berechnung (lokal) ===
function onlyHM(s?: string | null): string | null {
  if (!s) return null;
  const m = String(s).match(/^(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2,"0")}:${m[2]}` : null;
}
function formatRangeHM(a?: string | null, b?: string | null): string {
  const av = onlyHM(a) ?? "\u2014"; // —
  const bv = onlyHM(b) ?? "\u2014"; // —
  return `${av}\u2013${bv}`;        // –
}
function deriveRowHours(r: Row, winter: boolean): Row {
  const out: Row = { ...r };
  const v = onlyHM(r.time_von);
  const b = onlyHM(r.time_bis);
  out.time_von = v;
  out.time_bis = b;
  if (r.art === "arbeit" && v && b) {
    const [vh, vm] = v.split(":").map(Number);
    const [bh, bm] = b.split(":").map(Number);
    const start = vh*60 + vm;
    const end   = bh*60 + bm;
    const pause = Number(r.pause_min ?? 30);
    const workMin = Math.max(0, end - start - pause);
    // Winter-Überlappung 00:00–07:30 (= 450 Minuten) zählt doppelt
    const overlap = winter ? Math.max(0, Math.min(end, 450) - Math.max(start, 0)) : 0;
    const q = Math.round((workMin/60)*4)/4;
    const w = Math.round(((workMin + overlap)/60)*4)/4;
    out.hours_q   = q;
    out.hours_w_q = w;
  }
  return out;
}
// === Ende Zusatz ===

type Row = {
  id: string;
  datum: string;
  time_von: string | null;
  time_bis: string | null;
  pause_min: number | null;
  art: "arbeit" | "urlaub" | "krank" | "sonstiges";
  fahrer: boolean | null;
  note?: string | null;
  hours?: number;       // alt
  hours_q?: number;     // neu: gerundet (0.25-Schritte)
  hours_w_q?: number;   // neu: gerundet mit Winterregel
  created_at: string;
};
type SessionUser = { id: string; nachname: string } | null;
type Modus = "winter" | "sommer";

const MODUS_KEY = "arbeitszeiten_modus";

/* --- computeDerived hours fallback --- */
function parseHM(s?: string | null): number {
  if (!s) return NaN;
  const m = String(s).match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return NaN;
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  return hh*60 + mm;
}
function roundQuarter(h: number): number { return Math.max(0, Math.round(h * 4) / 4); }
function minutesBetween(vonMin: number, bisMin: number): number {
  const v = Math.max(0, vonMin|0), b = Math.max(0, bisMin|0);
  return Math.max(0, b - v);
}
function overlapMinutes(vonMin: number, bisMin: number, winStartMin = 0, winEndMin = 450 /* 07:30 */): number {
  const a1 = Math.max(vonMin, winStartMin);
  const a2 = Math.min(bisMin, winEndMin);
  return Math.max(0, a2 - a1);
}
function computeDerived(r: Row, winter: boolean): Row {
  if (r.art !== "arbeit") {
    // Urlaube/Krank/Sonstiges => 0
    const hq = Number(r.hours_q ?? 0);
    const hw = Number(r.hours_w_q ?? r.hours_q ?? 0);
    return { ...r, hours_q: hq, hours_w_q: hw };
  }
  // Wenn Backend-Werte da sind, nur normalisieren
  if (r.hours_q != null || r.hours_w_q != null) {
    const hq = Number(r.hours_q ?? 0);
    const hw = Number(r.hours_w_q ?? r.hours_q ?? 0);
    return { ...r, hours_q: hq, hours_w_q: hw };
  }
  const v = parseHM(r.time_von || "");
  const b = parseHM(r.time_bis || "");
  if (!Number.isFinite(v) || !Number.isFinite(b) || b <= v) {
    return { ...r, hours_q: 0, hours_w_q: 0 };
  }
  const pauseMin = Number(r.pause_min ?? 0);
  const workMin  = Math.max(0, minutesBetween(v, b) - pauseMin);
  const baseH    = workMin / 60;
  const winterOverlapMin = winter ? overlapMinutes(v, b) : 0; // 00:00–07:30 doppelt
  const winterH  = baseH + (winterOverlapMin / 60);
  const hq = roundQuarter(baseH);
  const hw = roundQuarter(winterH);
  return { ...r, hours_q: hq, hours_w_q: hw };
}
/* --- /computeDerived --- */
export default function ArbeitszeitenPage() {
  // Session + Status
  const [user, setUser] = useState<SessionUser>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Modus (persistent)
  const [modus, setModus] = useState<Modus>("sommer");

  // Zeitraum
  const [from, setFrom] = useState(addDaysISO(todayISO(), -14));
  const [to, setTo] = useState(todayISO());

  // Erfassung
  const [datum, setDatum] = useState(todayISO());
  const [art, setArt] = useState<"arbeit" | "urlaub" | "krank" | "sonstiges">("arbeit");
  const [von, setVon] = useState("07:00");
  const [bis, setBis] = useState(nowHM());
  const pause = 30; // fest
  const [fahrer, setFahrer] = useState(false);
  const [note, setNote] = useState("");

  // Liste
  const [rows, setRows] = useState<Row[]>([]);
  
  const derived = useMemo(() => rows.map(r => computeDerived(r, modus === "winter")), [rows, modus]);
  const totalRounded = useMemo(() => derived.reduce((s, r) => s + Number(r.hours_q || 0), 0), [derived]);
  const totalWinter  = useMemo(() => derived.reduce((s, r) => s + Number((r as any).hours_w_q ?? r.hours_q ?? 0), 0), [derived]);
// initiale Modus-Ladung
  useEffect(() => {
    const saved = (typeof window !== "undefined" && localStorage.getItem(MODUS_KEY)) as Modus | null;
    if (saved === "winter" || saved === "sommer") {
      setModus(saved);
      if (saved === "winter") { setVon("07:30"); setBis("16:00"); }
      else { setVon("07:00"); setBis("16:00"); }
    }
  }, []);

  function setWinter() {
    setModus("winter");
    localStorage.setItem(MODUS_KEY, "winter");
    setVon("07:30"); setBis("16:00");
  }
  function setSommer() {
    setModus("sommer");
    localStorage.setItem(MODUS_KEY, "sommer");
    setVon("07:00"); setBis("16:00");
  }

  /* ---------- Session + List load (mit StrictMode-Guard) ---------- */
  const didInit = useRef(false);
  async function fetchSession() {
    setErr(null);
    try {
      const r = await maFetch("/api/ma/session");
      if (!r.ok) { setUser(null); return; }
      const js = await r.json().catch(() => null);
      if (js?.user?.id) setUser({ id: String(js.user.id), nachname: js.user.nachname || "" });
      else setUser(null);
    } catch { setUser(null); }
  }
  async function reload() {
    setErr(null);
    try {
      const qs = new URLSearchParams({ from, to }).toString();
      const r = await maFetch(`/api/ma/time/list?${qs}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Laden fehlgeschlagen.");
      setRows((((js.items || []) as Row[]).map(x => deriveRowHours(x, modus === "winter"))) as Row[]);
    } catch (e: any) {
      setErr(e?.message || String(e)); setRows([]);
    }
  }
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    fetchSession().then(() => reload());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Heartbeat
  useEffect(() => {
    let timer: any;
    async function ping() {
      try {
        await maFetch("/api/ma/online", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device: ensureDeviceCookie() }),
        });
      } catch {}
    }
    if (user) { ping(); timer = setInterval(ping, 30_000); }
    return () => timer && clearInterval(timer);
  }, [user]);

  /* ---------- Login/Logout ---------- */
  const [loginNachname, setLoginNachname] = useState("");
  const [loginPin, setLoginPin] = useState("");
  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const r = await maFetch("/api/ma/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nachname: loginNachname.trim(), pin: loginPin.trim() }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Login fehlgeschlagen");
      setMsg("âœ“ Eingeloggt");
      setLoginPin("");
      await fetchSession(); await reload();
    } catch (e: any) { setErr(e?.message || String(e)); }
  }
  async function logout() {
    setErr(null); setMsg(null);
    try { await maFetch("/api/ma/logout", { method: "POST" }); setUser(null); setRows([]); }
    catch (e: any) { setErr(e?.message || String(e)); }
  }

  /* ---------- Speichern ---------- */
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const body: any = { datum, art, note: note?.trim() || null, fahrer };
      if (art === "arbeit") { body.time_von = von; body.time_bis = bis; body.pause_min = 30; }
      const r = await maFetch("/api/ma/time/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-ma-winter": modus === "winter" ? "1" : "0" },
        body: JSON.stringify(body),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Speichern fehlgeschlagen");
      setMsg("âœ“ Gespeichert");
      if (art === "arbeit") setBis(nowHM()); else setNote("");
      await reload();
    } catch (e: any) { setErr(e?.message || String(e)); }
  }

  /* ---------- LÃ¶schen ---------- */
  async function delRow(id: string) {
    try {
      if (!id) return;
      if (!confirm("Eintrag wirklich lÃ¶schen?")) return;
      setErr(null); setMsg(null);
      let r = await maFetch(`/api/ma/time/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!r.ok) {
        r = await maFetch(`/api/ma/time/delete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
        });
      }
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "LÃ¶schen fehlgeschlagen.");
      setRows(rows => rows.filter(x => x.id !== id));
      setMsg("âœ“ Eintrag gelÃ¶scht");
    } catch (e: any) { setErr(e?.message || String(e)); }
  }

  /* ---------- UI ---------- */
  if (!user) {
    return (
      <main className="p-6 max-w-md mx-auto space-y-4">
        <h1 className="text-xl font-bold">Arbeitszeiten</h1>
        <form onSubmit={login} className="grid gap-3 border rounded-xl p-4">
          <label className="grid gap-1">
            <span className="text-sm">Nachname</span>
            <input className="border rounded px-2 py-1" value={loginNachname}
              onChange={(e) => setLoginNachname(e.target.value)} autoComplete="family-name" placeholder="z. B. Jansen" />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">PIN (4-stellig)</span>
            <input className="border rounded px-2 py-1 tracking-widest" value={loginPin}
              onChange={(e) => setLoginPin(e.target.value.replace(/\D/g,"").slice(0,4))}
              inputMode="numeric" type="password" placeholder="****" />
          </label>
          {err && <div className="text-sm text-red-600">{err}</div>}
          {msg && <div className="text-sm text-green-700">{msg}</div>}
          <div className="flex gap-2 items-center pt-2" style={{ justifyContent: "space-between" }}>
            <button className="border rounded px-3 py-1" type="submit">Anmelden</button>
            <Link className="text-sm underline opacity-70" href="/einsaetzeMH">EinsÃ¤tze (MA)</Link>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <h1 className="text-xl font-bold">Arbeitszeiten</h1>

      <div className="flex items-center gap-2 text-sm">
        <div>Angemeldet: <strong>{user?.nachname}</strong></div>
        <Link className="underline opacity-70" href="/einsaetzeMH">EinsÃ¤tze (MA)</Link>
        <button className="ml-auto border rounded px-3 py-1" onClick={logout}>Abmelden</button>
      </div>

      {(err || msg) && (
        <div className={`text-sm p-2 rounded ${err ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {err || msg}
        </div>
      )}

      {/* Modus */}
      <section className="border rounded-xl p-4 space-y-3 bg-white">
        <div className="flex items-center gap-2">
          <div className="font-semibold">Modus:</div>
          <button className={`text-sm border rounded px-2 py-0.5 ${modus==="winter"?"bg-black text-white":""}`} onClick={setWinter}>
            Winter (07:30)
          </button>
          <button className={`text-sm border rounded px-2 py-0.5 ${modus==="sommer"?"bg-black text-white":""}`} onClick={setSommer}>
            Sommer (07:00)
          </button>
          <div className="ml-auto text-xs opacity-70">Bleibt gespeichert, bis du es Ã¤nderst.</div>
        </div>

        {/* Vorlagen */}
        <div className="flex items-center gap-2 text-sm">
          <div className="opacity-70">Vorlagen:</div>
          <button className="border rounded px-2 py-0.5" onClick={() => { setVon("07:00"); setBis("16:00"); setArt("arbeit"); }}>
            Moâ€“Do
          </button>
          <button className="border rounded px-2 py-0.5" onClick={() => { setVon("07:00"); setBis("14:00"); setArt("arbeit"); }}>
            Fr
          </button>
          <div className="ml-auto text-xs opacity-70">
            Pause immer 0,5 h (30 Min) Â· Winter-Regel: 00:00â€“07:30 doppelt
          </div>
        </div>

        {/* Erfassung */}
        <form onSubmit={save} className="grid md:grid-cols-6 gap-3">
          <label className="grid gap-1">
            <span className="text-sm">Datum</span>
            <input className="border rounded px-2 py-1" type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Art</span>
            <select className="border rounded px-2 py-1" value={art} onChange={(e) => setArt(e.target.value as any)}>
              <option value="arbeit">Arbeit</option>
              <option value="urlaub">Urlaub</option>
              <option value="krank">Krank</option>
              <option value="sonstiges">Sonstiges</option>
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Fahrer?</span>
            <select className="border rounded px-2 py-1" value={fahrer ? "1" : "0"} onChange={(e) => setFahrer(e.target.value === "1")}>
              <option value="0">Nein</option>
              <option value="1">Ja</option>
            </select>
          </label>

          {art === "arbeit" && (
            <>
              <label className="grid gap-1">
                <span className="text-sm">Von</span>
                <input className="border rounded px-2 py-1" value={von} onChange={(e) => setVon(e.target.value)} placeholder="07:00" />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Bis (Vorschlag: jetzt)</span>
                <input className="border rounded px-2 py-1" value={bis} onChange={(e) => setBis(e.target.value)} />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Pause</span>
                <input className="border rounded px-2 py-1 bg-gray-100" value="30 Minuten (fest)" disabled readOnly />
              </label>
            </>
          )}

          <label className="md:col-span-6 grid gap-1">
            <span className="text-sm">Notiz</span>
            <textarea className="border rounded px-2 py-1" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="optional" />
          </label>

          <div className="md:col-span-6 flex gap-2">
            <button className="border rounded px-3 py-1" type="submit">Speichern</button>
          </div>
        </form>
      </section>

      {/* Liste */}
      <section className="border rounded-xl p-4 space-y-3 bg-white">
        <div className="flex items-center gap-2">
          <div className="font-semibold">Meine EintrÃ¤ge</div>
          <label className="grid gap-1">
            <span className="text-sm">Von</span>
            <input className="border rounded px-2 py-1" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Bis</span>
            <input className="border rounded px-2 py-1" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button className="border rounded px-3 py-1" onClick={reload}>Aktualisieren</button>
          <a className="border rounded px-3 py-1" href={`/api/ma/time/export?from=${from}&to=${to}`}>Export (CSV)</a>
          <div className="ml-auto text-sm space-x-4">
            <span>Summe: <strong>{totalRounded.toFixed(2)} h</strong></span>
            <span>Summe (Winter): <strong>{totalWinter.toFixed(2)} h</strong></span>
          </div>
        </div>

        {!rows.length ? (
          <div className="text-sm opacity-70">Keine EintrÃ¤ge im Zeitraum.</div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {derived.map((r) => (
              <li key={r.id} className="p-3 grid md:grid-cols-7 gap-2 text-sm">
                <div><strong>{r.datum}</strong></div>
                <div>{r.art}</div>
                <div>{formatRangeHM(r.time_von, r.time_bis)}</div>
                <div>Pause {Number(r.pause_min ?? 0)} min</div>
                <div>{r.fahrer ? "Fahrer" : ""}</div>
                <div className="text-right">{Number(r.hours_q ?? r.hours ?? 0).toFixed(2)} h</div>
                <div className="text-right">
                  {(r.hours_w_q ?? r.hours_q ?? r.hours ?? 0).toFixed(2)} h
                  <button className="ml-2 border rounded px-2 py-0.5" onClick={() => delRow(r.id)}>LÃ¶schen</button>
                </div>
                {r.note && <div className="md:col-span-7 text-xs opacity-70">Notiz: {r.note}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}


