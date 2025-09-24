// src/pages/arbeitszeiten.tsx
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function nowHM() {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}
function addDaysISO(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/* === SNIPPET (NEU): ma_device Cookie sicherstellen === */
function ensureDeviceCookie() {
  const name = "ma_device";
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  if (m) return decodeURIComponent(m[1]);
  const id = Math.random().toString(36).slice(2, 10);
  const expires = new Date(Date.now() + 365 * 24 * 3600 * 1000).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(id)}; Path=/; Expires=${expires}`;
  return id;
}
/* === /SNIPPET === */

type Row = {
  id: string;
  datum: string;
  time_von: string | null;
  time_bis: string | null;
  pause_min: number | null;
  art: "arbeit" | "urlaub" | "krank" | "sonstiges";
  fahrer: boolean | null;
  note?: string | null;
  hours: number; // vom API berechnet
  created_at: string;
};

type SessionUser = { id: string; nachname: string } | null;

export default function ArbeitszeitenPage() {
  // Session / Login
  const [user, setUser] = useState<SessionUser>(null);
  const [loginNachname, setLoginNachname] = useState("");
  const [loginPin, setLoginPin] = useState("");

  // UI-Meldungen
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Zeitraum-Filter
  const [from, setFrom] = useState(addDaysISO(todayISO(), -14));
  const [to, setTo] = useState(todayISO());

  // Erfassung
  const [datum, setDatum] = useState(todayISO());
  const [art, setArt] = useState<"arbeit" | "urlaub" | "krank" | "sonstiges">("arbeit");
  const [von, setVon] = useState("07:00");
  const [bis, setBis] = useState(nowHM());
  const [pause, setPause] = useState<number>(0);
  const [fahrer, setFahrer] = useState(false);
  const [note, setNote] = useState("");

  // Liste
  const [rows, setRows] = useState<Row[]>([]);
  const total = useMemo(() => rows.reduce((s, r) => s + Number(r.hours || 0), 0), [rows]);

  // Session prüfen (Auto-Login, wenn ma_sess Cookie vorhanden)
  async function fetchSession() {
    try {
      const r = await fetch("/api/ma/session");
      if (r.ok) {
        const js = await r.json();
        setUser(js?.user || null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }

  useEffect(() => {
    fetchSession().then(() => {
      // Falls bereits eingeloggt, gleich laden
      reload().catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* === SNIPPET (NEU): Heartbeat an /api/ma/online, solange eingeloggt === */
  useEffect(() => {
    // Heartbeat alle 30s, solange eingeloggt
    let timer: any;
    async function ping() {
      try {
        const dev = ensureDeviceCookie();
        await fetch("/api/ma/online", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-ma-device": dev },
          body: JSON.stringify({ device: dev }),
        });
      } catch {}
    }
    if (user) {
      ping();
      timer = setInterval(ping, 30_000);
    }
    return () => timer && clearInterval(timer);
  }, [user]);
  /* === /SNIPPET === */

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const device = (document.cookie.match(/(?:^|;\s*)ma_device=([^;]+)/)?.[1]) || "";
      const r = await fetch("/api/ma/login", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-ma-device": device },
        body: JSON.stringify({ nachname: loginNachname.trim(), pin: loginPin.trim() }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Login fehlgeschlagen");
      await fetchSession();
      setMsg("Angemeldet.");
      await reload();
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  }

  async function logout() {
    try {
      await fetch("/api/ma/logout", { method: "POST" });
    } catch {}
    setUser(null);
    setRows([]);
  }

  async function reload() {
    setErr(null);
    try {
      const url = new URLSearchParams({ from, to });
      const r = await fetch(`/api/ma/time/list?${url.toString()}`);
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Laden fehlgeschlagen.");
      setRows((js.items || []) as Row[]);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setRows([]);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      const body: any = {
        datum,
        art,
        note: note?.trim() || null,
        fahrer,
      };
      if (art === "arbeit") {
        body.time_von = von;
        body.time_bis = bis;
        body.pause_min = Number.isFinite(pause) ? pause : 0;
      }
      const r = await fetch("/api/ma/time/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Speichern fehlgeschlagen");
      setMsg("Gespeichert.");
      // kleine Reset-Helfer
      if (art === "arbeit") {
        setBis(nowHM());
        setPause(0);
      }
      setNote("");
      await reload();
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  }

  // --- RENDER ---

  if (!user) {
    return (
      <main className="p-6 max-w-md mx-auto space-y-4">
        <h1 className="text-xl font-bold">Arbeitszeiten</h1>
        <form onSubmit={login} className="grid gap-3 border rounded-xl p-4">
          <label className="grid gap-1">
            <span className="text-sm">Nachname</span>
            <input
              className="border rounded px-2 py-1"
              value={loginNachname}
              onChange={(e) => setLoginNachname(e.target.value)}
              placeholder="z. B. Müller"
              autoFocus
            />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">PIN (4-stellig)</span>
            <input
              className="border rounded px-2 py-1 tracking-widest"
              value={loginPin}
              onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              type="password"
              placeholder="****"
            />
          </label>
          {err && <div className="text-sm text-red-600">{err}</div>}
          <div className="flex gap-2">
            <button className="border rounded px-3 py-1 hover:bg-black/5" type="submit">
              Anmelden
            </button>
            <Link href="/einsaetzeMA" className="border rounded px-3 py-1 hover:bg-black/5">
              Einsätze (MA)
            </Link>
          </div>
        </form>
      </main>
    );
  }

  return (
    <main className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Arbeitszeiten</h1>
        <div className="flex items-center gap-3 text-sm">
          <span className="opacity-70">
            Angemeldet: <strong>{user?.nachname}</strong>
          </span>
          <Link href="/einsaetzeMA" className="underline">
            Einsätze (MA)
          </Link>
          <button className="border rounded px-3 py-1" onClick={logout}>
            Abmelden
          </button>
        </div>
      </div>

      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}
      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}

      {/* Erfassung */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Neu erfassen</h2>
        <form onSubmit={save} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1">
            <span className="text-sm">Datum</span>
            <input
              className="border rounded px-2 py-1"
              type="date"
              value={datum}
              onChange={(e) => setDatum(e.target.value)}
            />
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Art</span>
            <select
              className="border rounded px-2 py-1"
              value={art}
              onChange={(e) => setArt(e.target.value as any)}
            >
              <option value="arbeit">Arbeit</option>
              <option value="urlaub">Urlaub</option>
              <option value="krank">Krank</option>
              <option value="sonstiges">Sonstiges</option>
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-sm">Fahrer?</span>
            <select
              className="border rounded px-2 py-1"
              value={fahrer ? "1" : "0"}
              onChange={(e) => setFahrer(e.target.value === "1")}
            >
              <option value="0">Nein</option>
              <option value="1">Ja</option>
            </select>
          </label>

          {art === "arbeit" && (
            <>
              <label className="grid gap-1">
                <span className="text-sm">Von</span>
                <input
                  className="border rounded px-2 py-1"
                  type="time"
                  value={von}
                  onChange={(e) => setVon(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Bis (Vorschlag: jetzt)</span>
                <input
                  className="border rounded px-2 py-1"
                  type="time"
                  value={bis}
                  onChange={(e) => setBis(e.target.value)}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-sm">Pause (Minuten)</span>
                <input
                  className="border rounded px-2 py-1"
                  type="number"
                  min={0}
                  value={pause}
                  onChange={(e) => setPause(parseInt(e.target.value || "0", 10))}
                />
              </label>
            </>
          )}

          <label className="md:col-span-3 grid gap-1">
            <span className="text-sm">Notiz</span>
            <input
              className="border rounded px-2 py-1"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="optional"
            />
          </label>

          <div className="md:col-span-3">
            <button className="border rounded px-3 py-1" type="submit">
              Speichern
            </button>
          </div>
        </form>
      </section>

      {/* Filter + Export + Liste */}
      <section className="rounded-xl border p-4">
        <h2 className="font-semibold mb-3">Meine Einträge</h2>
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <label className="grid gap-1">
            <span className="text-sm">Von</span>
            <input
              className="border rounded px-2 py-1"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Bis</span>
            <input
              className="border rounded px-2 py-1"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button className="border rounded px-3 py-1" onClick={reload}>
            Aktualisieren
          </button>
          <a
            className="border rounded px-3 py-1"
            href={`/api/ma/time/export?from=${from}&to=${to}`}
          >
            Export (CSV)
          </a>
          <div className="ml-auto text-sm">
            Summe: <strong>{total.toFixed(2)} h</strong>
          </div>
        </div>

        {!rows.length ? (
          <div className="text-sm opacity-70">Keine Einträge im Zeitraum.</div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {rows.map((r) => (
              <li key={r.id} className="p-3 grid md:grid-cols-6 gap-2 text-sm">
                <div>
                  <strong>{r.datum}</strong>
                </div>
                <div>{r.art}</div>
                <div>
                  {(r.time_von ?? "—") + "–" + (r.time_bis ?? "—")}
                </div>
                <div>Pause {Number(r.pause_min ?? 0)} min</div>
                <div>{r.fahrer ? "Fahrer" : ""}</div>
                <div className="text-right">
                  {Number(r.hours || 0).toFixed(2)} h
                </div>
                {r.note && (
                  <div className="md:col-span-6 text-xs opacity-70">
                    Notiz: {r.note}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
