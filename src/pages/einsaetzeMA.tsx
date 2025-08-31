// src/pages/einsaetzeMA.tsx
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabaseBrowser";

/* ---------- Utils ---------- */
function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(String(iso) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** ISO -> 31.08.2025 */
function fmtDE(iso?: string | null) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).split("-");
  if (!y || !m || !d) return iso as string;
  return `${d}.${m}.${y}`;
}
function toHM(v?: string | null) {
  if (!v) return "";
  const s = String(v);
  return s.length >= 5 ? s.slice(0, 5) : s;
}
function nowHM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}
/** Sicher: alles erst zu String koerzieren, dann vergleichen */
function compareISO(a?: unknown, b?: unknown) {
  return String(a ?? "").localeCompare(String(b ?? ""));
}
function daysBetweenISO(a: string, b: string) {
  const A = new Date(String(a) + "T00:00:00Z");
  const B = new Date(String(b) + "T00:00:00Z");
  if (isNaN(A.getTime()) || isNaN(B.getTime())) return 0;
  // b - a (Anzahl Tage von a bis b)
  return Math.floor((B.getTime() - A.getTime()) / 86_400_000);
}

/* Farbe nach Fälligkeit */
function colorForDue(dueISO: string) {
  const C = { green: "#16a34a", yellow: "#f59e0b", red: "#dc2626" } as const;
  const t = todayISO();
  const diff = daysBetweenISO(t, dueISO);
  if (diff < 0) return C.red; // überfällig (due < today)
  if (diff <= 3) return C.yellow; // bald fällig
  return C.green;
}
function dueBadge(dueISO: string) {
  const t = todayISO();
  const diff = daysBetweenISO(t, dueISO);
  if (diff < 0) return `Überfällig seit ${Math.abs(diff)} Tag(en)`;
  if (diff === 0) return "Heute fällig";
  return `Fällig in ${diff} Tag(en)`;
}

/* Kürzel-Definitionen (Work-Flags in 'einsatz') */
const WORK_FIELDS = [
  { key: "work_rs", label: "RS", title: "Rasenschnitt" },
  { key: "work_hs", label: "HS", title: "Heckenschnitt" },
  { key: "work_ss", label: "SS", title: "Strauchschnitt" },
  { key: "work_bp", label: "BP", title: "Beetpflege" },
  { key: "work_grau", label: "Grau", title: "Grauflächenpflege" },
  { key: "work_l", label: "L", title: "Laub" },
  { key: "work_wk", label: "WK", title: "Wildkraut" },
  { key: "work_muell", label: "M", title: "Müll" },
] as const;

/* ---------- Types ---------- */
type Mitarbeiter = {
  id: string;
  name: string;
  vorname: string;
  nachname: string | null;
  kolonne_id: string | null;
  pin_plain?: string | null;
};
type EinsatzRow = {
  id: string;
  baustelle_id: string;
  datum: string;
  time_von: string | null;
  time_bis: string | null;
  crew_size: number | null;
  status: string;
  dauer_hours?: number | null;
  mitarbeiterstunden?: number | null;
  schnittgut_sum_m3?: number | null;
  work_rs?: boolean;
  work_hs?: boolean;
  work_ss?: boolean;
  work_bp?: boolean;
  work_grau?: boolean;
  work_l?: boolean;
  work_wk?: boolean;
  work_muell?: boolean;
  baustelle?: {
    id: string;
    name: string;
    nummer?: string | number | null;
    rhythm_days?: number | null;
    start_date?: string | null;
  } | null;
  kolonne?: { id: string; name: string } | null;
};

type SiteCard = {
  baustelle_id: string;
  baustelle_name: string;
  baustelle_nummer?: string | null;
  rhythm_days?: number | null;
  start_date?: string | null;
  last_done?: string | null; // letzter Durchgang
  next_due: string; // NUR 1x rhythmus addiert
  color: string;
  diff_to_today: number;
  row: EinsatzRow; // repräsentativer (nächster) geplanter Einsatz
};

export default function EinsaetzeMA() {
  const sb = useMemo(() => supabase(), []);
  const [ready, setReady] = useState(false);

  // Sichtfenster
  const [qDaysForward, setQDaysForward] = useState<number>(60);
  const DAYS_BACK = 120;

  // Login
  const [nameInput, setNameInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [loginErr, setLoginErr] = useState<string | null>(null);
  const [ma, setMa] = useState<Mitarbeiter | null>(null);

  // Daten
  const [cards, setCards] = useState<SiteCard[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Zeit- und Extra-Formular
  const [openZeitId, setOpenZeitId] = useState<string | null>(null);
  const [zeitDraft, setZeitDraft] = useState<Record<string, any>>({});
  const [openExtraId, setOpenExtraId] = useState<string | null>(null);
  const [extraDraft, setExtraDraft] = useState<Record<string, any>>({});

  useEffect(() => {
    const savedName = localStorage.getItem("MA_NAME");
    if (savedName) setNameInput(savedName);
    setReady(true);
  }, []);

  // Presence (optional)
  useEffect(() => {
    if (!ma) return;
    const deviceKey =
      "ma-" +
      (localStorage.getItem("MA_DEVICE") ||
        Math.random().toString(36).slice(2));
    localStorage.setItem("MA_DEVICE", deviceKey);

    const ch = sb.channel("presence:ma", {
      config: { presence: { key: deviceKey } },
    });
    const meta = {
      name: ma.vorname || ma.name,
      user_id: null,
      kolonne_id: ma.kolonne_id,
      at: new Date().toISOString(),
      role: "ma",
    };
    ch.subscribe((st) => {
      if (st === "SUBSCRIBED") ch.track(meta);
    });
    const tick = setInterval(
      () => ch.track({ ...meta, at: new Date().toISOString() }),
      25_000,
    );
    return () => {
      clearInterval(tick);
      sb.removeChannel(ch);
    };
  }, [sb, ma]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginErr(null);
    try {
      const n = nameInput.trim();
      const p = pinInput.trim();
      if (!n || !/^\d{4}$/.test(p)) {
        setLoginErr("Bitte Name und 4-stelligen PIN eingeben.");
        return;
      }
      const { data: found, error } = await sb
        .from("mitarbeiter")
        .select("id, name, vorname, nachname, kolonne_id, pin_plain")
        .or(`name.ilike.${n},vorname.ilike.${n},nachname.ilike.${n}`)
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!found) return setLoginErr("Mitarbeiter nicht gefunden.");
      if ((found.pin_plain || "") !== p) return setLoginErr("PIN falsch.");

      const full: Mitarbeiter = {
        id: found.id,
        name: found.name,
        vorname: found.vorname,
        nachname: found.nachname,
        kolonne_id: found.kolonne_id,
        pin_plain: found.pin_plain,
      };
      setMa(full);
      localStorage.setItem("MA_NAME", n);
      await loadCards();
    } catch (e: any) {
      setLoginErr(e?.message || String(e));
    }
  }

  async function handleLogout() {
    setMa(null);
    setCards([]);
    setPinInput("");
    setLoginErr(null);
  }

  /* ---- Datenaufbereitung pro Baustelle (nur die nächste Fälligkeit) ---- */
  async function loadCards() {
    if (!ma) return;
    setErr(null);
    const t = todayISO();
    const start = addDaysISO(t, -DAYS_BACK);
    const end = addDaysISO(t, qDaysForward);

    // 1) Offene/kommende Einsätze im Fenster
    const sel = await sb
      .from("einsatz")
      .select(
        `
        id, baustelle_id, datum, time_von, time_bis, crew_size, status,
        dauer_hours, mitarbeiterstunden, schnittgut_sum_m3,
        work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell,
        baustelle:baustelle_id ( id, nummer, name, rhythm_days, start_date ),
        kolonne:kolonne_id ( id, name )
      `,
      )
      .neq("status", "erledigt")
      .gte("datum", start)
      .lte("datum", end)
      .order("datum", { ascending: true })
      .order("time_von", { ascending: true });

    if (sel.error) {
      setErr(sel.error.message);
      return;
    }
    const rows = (sel.data || []).map((r: any) => ({
      ...r,
      time_von: toHM(r.time_von),
      time_bis: toHM(r.time_bis),
    })) as EinsatzRow[];

    if (rows.length === 0) {
      setCards([]);
      return;
    }

    const siteIds = Array.from(new Set(rows.map((r) => r.baustelle_id)));
    if (!siteIds.length) {
      setCards([]);
      return;
    }

    // 2) Letztes ERLEDIGT pro Baustelle (Basis für Rhythmus)
    const doneQ = await sb
      .from("einsatz")
      .select("baustelle_id, datum, status")
      .in("baustelle_id", siteIds)
      .eq("status", "erledigt")
      .order("datum", { ascending: false });

    if (doneQ.error && doneQ.error.code !== "PGRST116") {
      setErr(doneQ.error.message);
      return;
    }

    const lastDoneMap = new Map<string, string>(); // baustelle_id -> datum
    for (const d of doneQ.data || []) {
      const key = String((d as any).baustelle_id);
      if (!lastDoneMap.has(key)) {
        lastDoneMap.set(key, (d as any).datum);
      }
    }

    // 3) Gruppieren nach Baustelle, „repräsentativer“ geplanter Einsatz & Fälligkeit
    const bySite = new Map<string, EinsatzRow[]>();
    rows.forEach((r) => {
      const arr = bySite.get(r.baustelle_id) || [];
      arr.push(r);
      bySite.set(r.baustelle_id, arr);
    });

    const out: SiteCard[] = [];
    for (const [siteId, list] of bySite) {
      // repräsentativer Einsatz = nächster (kleinstes datum+time)
      const repr = [...list].sort(
        (a, b) =>
          compareISO(a.datum, b.datum) ||
          compareISO(a.time_von || "", b.time_von || ""),
      )[0];

      const rhythm = repr.baustelle?.rhythm_days ?? null;
      const startDate = repr.baustelle?.start_date ?? null;

      // „Letzter Durchgang“ Priorität:
      // 1) letzter erledigter Einsatz
      // 2) start_date der Baustelle
      // 3) sonst der letzte Termin <= heute (oder frühester bekannte)
      let lastDone: string | null =
        lastDoneMap.get(String(siteId)) || startDate || null;
      if (!lastDone) {
        const today = todayISO();
        const past = [...list]
          .filter((r) => compareISO(r.datum, today) <= 0)
          .sort((a, b) => compareISO(b.datum, a.datum)); // absteigend
        if (past[0]?.datum) lastDone = past[0].datum;
        else lastDone = [...list].sort((a, b) => compareISO(a.datum, b.datum))[0]
          ?.datum || today;
      }

      // *** WICHTIG: Fälligkeit = GENAU EINMAL rhythm_days addieren ***
      // (Nicht bis ≥ heute hochzählen – so bleiben überfällige korrekt im Vergangenheitsbereich)
      let due = repr.datum; // Fallback, falls kein Rhythmus
      if (rhythm && rhythm > 0) {
        due = addDaysISO(lastDone!, rhythm);
      }

      const diff = daysBetweenISO(todayISO(), due);
      out.push({
        baustelle_id: siteId,
        baustelle_name: repr.baustelle?.name || "—",
        baustelle_nummer:
          repr.baustelle?.nummer == null
            ? null
            : String(repr.baustelle.nummer),
        rhythm_days: rhythm ?? null,
        start_date: startDate ?? null,
        last_done: lastDone,
        next_due: due,
        color: colorForDue(due),
        diff_to_today: diff,
        row: repr,
      });
    }

    // Sortierung: rot -> gelb -> grün; dann nach Fälligkeit; dann nach Nummer
    const rank: Record<string, number> = {
      "#dc2626": 0,
      "#f59e0b": 1,
      "#16a34a": 2,
    };
    out.sort(
      (a, b) =>
        (rank[a.color] - rank[b.color]) ||
        compareISO(a.next_due, b.next_due) ||
        compareISO(a.baustelle_nummer || "", b.baustelle_nummer || ""),
    );

    setCards(out);
  }

  async function toggleStatus(row: EinsatzRow) {
    setSavingId(row.id);
    try {
      const next = row.status === "erledigt" ? "geplant" : "erledigt";
      const { error } = await sb
        .from("einsatz")
        .update({ status: next })
        .eq("id", row.id);
      if (error) throw error;
      await loadCards();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setSavingId(null);
    }
  }

  async function setWork(
    row: EinsatzRow,
    key: keyof EinsatzRow,
    val: boolean,
  ) {
    const { error } = await sb
      .from("einsatz")
      .update({ [key]: val })
      .eq("id", row.id);
    if (error) {
      alert(error.message);
      return;
    }
    setCards((prev) =>
      prev.map((c) =>
        c.row.id === row.id
          ? { ...c, row: { ...c.row, [key]: val } as any }
          : c,
      ),
    );
  }

  async function stepSchnittgut(row: EinsatzRow, delta: number) {
    const next = Math.max(
      0,
      Math.round((Number(row.schnittgut_sum_m3 || 0) + delta) * 100) / 100,
    );
    const { error } = await sb
      .from("einsatz")
      .update({ schnittgut_sum_m3: next })
      .eq("id", row.id);
    if (error) {
      alert(error.message);
      return;
    }
    setCards((prev) =>
      prev.map((c) =>
        c.row.id === row.id
          ? { ...c, row: { ...c.row, schnittgut_sum_m3: next } }
          : c,
      ),
    );
  }

  useEffect(() => {
    if (!ma) return;
    void loadCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ma, qDaysForward]);

  if (!ready) return null;

  /* -------- Login -------- */
  if (!ma) {
    return (
      <main className="p-6 max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Einsätze (Mitarbeiter)</h1>
          <nav className="text-sm flex gap-3">
            <Link href="/">Start</Link>
            <Link href="/admin">Admin</Link>
            <Link href="/einsaetze">Alle Einsätze</Link>
          </nav>
        </div>

        <form
          onSubmit={handleLogin}
          className="grid gap-3 border rounded-xl p-4"
        >
          <label className="grid gap-1">
            <span className="text-sm">Name</span>
            <input
              className="border rounded px-2 py-1"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="z. B. Max oder Nachname"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">PIN (4-stellig)</span>
            <input
              className="border rounded px-2 py-1 tracking-widest"
              value={pinInput}
              onChange={(e) =>
                setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              inputMode="numeric"
              placeholder="••••"
            />
          </label>
          {loginErr && <div className="text-sm text-red-600">{loginErr}</div>}
          <div className="flex gap-2">
            <button
              className="border rounded px-3 py-1 hover:bg-black/5"
              type="submit"
            >
              Anmelden
            </button>
            <button
              className="border rounded px-3 py-1 hover:bg-black/5"
              type="button"
              onClick={() => {
                setNameInput("");
                setPinInput("");
                setLoginErr(null);
              }}
            >
              Zurücksetzen
            </button>
          </div>
        </form>
      </main>
    );
  }

  const urgent = cards.filter((c) => c.color !== "#16a34a");
  const greenRest = cards.filter((c) => c.color === "#16a34a");

  /* -------- Render -------- */
  return (
    <main className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Einsätze (Mitarbeiter)</h1>
        <nav className="text-sm flex gap-3">
          <Link href="/">Start</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/einsaetze">Alle Einsätze</Link>
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="px-2 py-1 rounded border bg-white">
          Angemeldet als{" "}
          <strong>
            {ma.vorname} {ma.nachname || ma.name}
          </strong>
        </div>
        <button
          className="border rounded px-2 py-1 hover:bg-black/5"
          onClick={handleLogout}
        >
          Abmelden
        </button>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-sm">Zeitraum vorwärts</span>
          <select
            className="border rounded px-2 py-1"
            value={qDaysForward}
            onChange={(e) => setQDaysForward(parseInt(e.target.value, 10))}
          >
            <option value={14}>14 Tage</option>
            <option value={30}>30 Tage</option>
            <option value={60}>60 Tage</option>
            <option value={90}>90 Tage</option>
          </select>
          <span className="text-xs opacity-70">
            (Rückblick: {DAYS_BACK} Tage)
          </span>
        </div>
      </div>

      {err && (
        <div className="text-sm p-2 rounded border bg-red-50">{err}</div>
      )}

      {/* Dringend (rot/gelb) groß */}
      <section>
        <h2 className="font-semibold mb-2">
          Dringend (überfällig oder in Kürze)
        </h2>
        {!urgent.length ? (
          <div className="text-sm opacity-70">Keine dringenden Einsätze.</div>
        ) : (
          <ul className="space-y-3">
            {urgent.map((c) => {
              const r = c.row;
              return (
                <li
                  key={c.baustelle_id}
                  className="p-3 rounded border"
                  style={{
                    borderColor: c.color,
                    boxShadow: `inset 6px 0 0 0 ${c.color}`,
                    background: `${c.color}20`,
                  }}
                >
                  <div className="text-sm font-medium">
                    {c.baustelle_nummer ? `${c.baustelle_nummer} · ` : ""}
                    {c.baustelle_name}
                  </div>

                  <div className="text-xs opacity-90">
                    <strong>Letzter Durchgang:</strong>{" "}
                    {fmtDE(c.last_done)}{" "}
                    {c.rhythm_days
                      ? `· Rhythmus: ${c.rhythm_days} Tage`
                      : ""}
                    {" · "}
                    <strong>Fälligkeit:</strong> {fmtDE(c.next_due)} (
                    {dueBadge(c.next_due)})
                  </div>

                  <div className="text-xs opacity-80 mb-2">
                    {r.kolonne?.name ? `Kolonne ${r.kolonne.name} · ` : ""}
                    Geplant: {fmtDE(r.datum)} {r.time_von ?? ""}–{r.time_bis ?? ""} ·
                    Crew {r.crew_size ?? "—"} · Zeit:{" "}
                    {Number(r.dauer_hours ?? 0).toFixed(2)} h ·{" "}
                    {Number(r.mitarbeiterstunden ?? 0).toFixed(2)} MA-Std
                    {r.schnittgut_sum_m3 != null
                      ? ` · Schnittgut: ${Number(r.schnittgut_sum_m3).toFixed(
                          2,
                        )} m³`
                      : ""}
                  </div>

                  {/* Kürzel */}
                  <div className="flex flex-wrap gap-2 text-xs mb-2">
                    {WORK_FIELDS.map((wf) => (
                      <label
                        key={String(wf.key)}
                        className="inline-flex items-center gap-1 border rounded px-2 py-1 bg-white/70"
                        title={wf.title}
                      >
                        <input
                          type="checkbox"
                          checked={!!(r as any)[wf.key]}
                          onChange={(e) =>
                            setWork(r, wf.key as any, e.target.checked)
                          }
                        />
                        <span>{wf.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Entsorgung m³: 0,25 Schritte */}
                  <div className="flex items-center gap-2 text-xs mb-2">
                    <span className="opacity-70">Schnittgut (m³):</span>
                    <button
                      className="border rounded px-2 py-0.5 bg-white hover:bg-black/5"
                      onClick={() => stepSchnittgut(r, -0.25)}
                      type="button"
                    >
                      −0,25
                    </button>
                    <span className="font-mono">
                      {Number(r.schnittgut_sum_m3 || 0).toFixed(2)}
                    </span>
                    <button
                      className="border rounded px-2 py-0.5 bg-white hover:bg-black/5"
                      onClick={() => stepSchnittgut(r, +0.25)}
                      type="button"
                    >
                      +0,25
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      className="border rounded px-3 py-1 text-xs bg-white hover:bg-black/5"
                      onClick={() =>
                        setOpenZeitId(openZeitId === r.id ? null : r.id)
                      }
                    >
                      {openZeitId === r.id
                        ? "Zeit-Formular schließen"
                        : "Zeit erfassen"}
                    </button>
                    <button
                      className="border rounded px-3 py-1 text-xs bg-white hover:bg-black/5"
                      onClick={() =>
                        setOpenExtraId(openExtraId === r.id ? null : r.id)
                      }
                    >
                      {openExtraId === r.id
                        ? "Zusatzarbeiten schließen"
                        : "Zusätzliche Arbeiten"}
                    </button>
                    <button
                      className="border rounded px-3 py-1 text-xs bg-white hover:bg-black/5"
                      onClick={() => toggleStatus(r)}
                      disabled={savingId === r.id}
                    >
                      {r.status === "erledigt"
                        ? "Auf „geplant“ setzen"
                        : "Als erledigt markieren"}
                    </button>
                  </div>

                  {openZeitId === r.id && (
                    <ZeitForm
                      r={r}
                      onSaved={async () => {
                        await loadCards();
                        setOpenZeitId(null);
                      }}
                      zeitDraft={zeitDraft}
                      setZeitDraft={setZeitDraft}
                    />
                  )}
                  {openExtraId === r.id && (
                    <ExtraForm
                      r={r}
                      draft={extraDraft}
                      setDraft={setExtraDraft}
                      onSaved={async () => {
                        setOpenExtraId(null);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Weitere (grün) kompakt */}
      <section>
        <h2 className="font-semibold mb-2">Weitere (geplant, grün)</h2>
        {!greenRest.length ? (
          <div className="text-sm opacity-70">Keine weiteren Einsätze.</div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {greenRest.map((c) => {
              const r = c.row;
              return (
                <li
                  key={c.baustelle_id}
                  className="p-3"
                  style={{
                    borderLeft: `6px solid ${c.color}`, // optisch grün markieren
                    background: `${c.color}10`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm">
                      <div className="font-medium">
                        {c.baustelle_nummer
                          ? `${c.baustelle_nummer} · `
                          : ""}
                        {c.baustelle_name}
                      </div>
                      <div className="text-xs opacity-80">
                        <strong>Letzter Durchgang:</strong>{" "}
                        {fmtDE(c.last_done)}{" "}
                        {c.rhythm_days
                          ? `· Rhythmus: ${c.rhythm_days} Tage`
                          : ""}
                        {" · "}
                        <strong>Fälligkeit:</strong> {fmtDE(c.next_due)} (
                        {dueBadge(c.next_due)})
                        {" · Geplant: "}
                        {fmtDE(r.datum)} {r.time_von}–{r.time_bis} · Crew{" "}
                        {r.crew_size ?? "—"}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        className="border rounded px-2 py-1 text-xs bg-white hover:bg-black/5"
                        onClick={() =>
                          setOpenZeitId(openZeitId === r.id ? null : r.id)
                        }
                      >
                        {openZeitId === r.id ? "Zeit schließen" : "Zeit"}
                      </button>
                      <button
                        className="border rounded px-2 py-1 text-xs bg-white hover:bg-black/5"
                        onClick={() =>
                          setOpenExtraId(openExtraId === r.id ? null : r.id)
                        }
                      >
                        {openExtraId === r.id ? "Zusatz zu" : "Zusatz"}
                      </button>
                      <button
                        className="border rounded px-2 py-1 text-xs bg-white hover:bg-black/5"
                        onClick={() => toggleStatus(r)}
                        disabled={savingId === r.id}
                      >
                        {r.status === "erledigt" ? "→ geplant" : "→ erledigt"}
                      </button>
                    </div>
                  </div>

                  {/* Kürzel kompakt */}
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {WORK_FIELDS.map((wf) => (
                      <label
                        key={String(wf.key)}
                        className="inline-flex items-center gap-1 border rounded px-2 py-1 bg-white/70"
                        title={wf.title}
                      >
                        <input
                          type="checkbox"
                          checked={!!(r as any)[wf.key]}
                          onChange={(e) =>
                            setWork(r, wf.key as any, e.target.checked)
                          }
                        />
                        <span>{wf.label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Schnittgut Stepper */}
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    <span className="opacity-70">Schnittgut (m³):</span>
                    <button
                      className="border rounded px-2 py-0.5 bg-white hover:bg-black/5"
                      onClick={() => stepSchnittgut(r, -0.25)}
                      type="button"
                    >
                      −0,25
                    </button>
                    <span className="font-mono">
                      {Number(r.schnittgut_sum_m3 || 0).toFixed(2)}
                    </span>
                    <button
                      className="border rounded px-2 py-0.5 bg-white hover:bg-black/5"
                      onClick={() => stepSchnittgut(r, +0.25)}
                      type="button"
                    >
                      +0,25
                    </button>
                  </div>

                  {openZeitId === r.id && (
                    <div className="mt-3">
                      <ZeitForm
                        r={r}
                        onSaved={async () => {
                          await loadCards();
                          setOpenZeitId(null);
                        }}
                        zeitDraft={zeitDraft}
                        setZeitDraft={setZeitDraft}
                      />
                    </div>
                  )}
                  {openExtraId === r.id && (
                    <div className="mt-3">
                      <ExtraForm
                        r={r}
                        draft={extraDraft}
                        setDraft={setExtraDraft}
                        onSaved={() => setOpenExtraId(null)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

/* ---------- Zeit-Formular (nur Baustellenzeit) ---------- */
function ZeitForm({
  r,
  zeitDraft,
  setZeitDraft,
  onSaved,
}: {
  r: EinsatzRow;
  zeitDraft: Record<string, any>;
  setZeitDraft: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  onSaved: () => void | Promise<void>;
}) {
  return (
    <div className="grid gap-3 text-sm bg-white/70 border rounded p-3">
      <div className="grid md:grid-cols-6 gap-2">
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Datum</span>
          <input
            type="date"
            className="border rounded px-2 py-1"
            defaultValue={r.datum || todayISO()}
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: { ...(d[r.id] || {}), datum: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Von</span>
          <input
            type="time"
            className="border rounded px-2 py-1"
            defaultValue={toHM(r.time_von) || "07:00"}
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: { ...(d[r.id] || {}), time_von: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Bis (Vorschlag: jetzt)</span>
          <input
            type="time"
            className="border rounded px-2 py-1"
            defaultValue={nowHM()}
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: { ...(d[r.id] || {}), time_bis: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Pause (Min)</span>
          <input
            type="number"
            min={0}
            className="border rounded px-2 py-1"
            defaultValue={0}
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: {
                  ...(d[r.id] || {}),
                  pause_min: parseInt(e.target.value || "0", 10),
                },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Crew</span>
          <input
            type="number"
            min={1}
            max={50}
            className="border rounded px-2 py-1"
            defaultValue={r.crew_size ?? 2}
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: {
                  ...(d[r.id] || {}),
                  crew_size: parseInt(e.target.value || "1", 10),
                },
              }))
            }
          />
        </label>
        <label className="grid gap-1 md:col-span-3">
          <span className="text-[11px] opacity-70">Notiz</span>
          <input
            className="border rounded px-2 py-1"
            onChange={(e) =>
              setZeitDraft((d) => ({
                ...d,
                [r.id]: { ...(d[r.id] || {}), note: e.target.value },
              }))
            }
          />
        </label>
      </div>

      <div className="flex gap-2">
        <button
          className="border rounded px-3 py-1 bg-white hover:bg-black/5"
          onClick={async () => {
            const d = zeitDraft[r.id] || {};
            const payload = {
              einsatz_id: r.id,
              baustelle_id: r.baustelle_id,
              datum: d.datum || r.datum || todayISO(),
              time_von: d.time_von || toHM(r.time_von) || "07:00",
              time_bis: d.time_bis || nowHM(),
              pause_min: Number(d.pause_min || 0),
              crew_size: Number(d.crew_size || r.crew_size || 1),
              note: d.note || "",
            };

            // Minimalvariante: direkt in 'einsatz' schreiben
            const { error } = await supabase()
              .from("einsatz")
              .update({
                datum: payload.datum,
                time_von: payload.time_von,
                time_bis: payload.time_bis,
                crew_size: payload.crew_size,
              })
              .eq("id", r.id);
            if (error) {
              alert(error.message);
              return;
            }
            await onSaved();
          }}
          type="button"
        >
          Speichern
        </button>
      </div>
    </div>
  );
}

/* ---------- Zusatzarbeiten-Form ---------- */
/** Erwartete Tabelle: public.einsatz_extra
 *  empfohlene Spalten:
 *   - id uuid default gen_random_uuid()
 *   - einsatz_id uuid
 *   - baustelle_id uuid
 *   - datum date
 *   - time_von text / time
 *   - time_bis text / time
 *   - mitarbeiter text   (z. B. "David, Max")
 *   - beschreibung text
 *   - created_at timestamptz default now()
 */
function ExtraForm({
  r,
  draft,
  setDraft,
  onSaved,
}: {
  r: EinsatzRow;
  draft: Record<string, any>;
  setDraft: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  onSaved: () => void | Promise<void>;
}) {
  const d = draft[r.id] || {};
  return (
    <div className="grid gap-3 text-sm bg-white/70 border rounded p-3">
      <div className="grid md:grid-cols-5 gap-2">
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Datum</span>
          <input
            type="date"
            className="border rounded px-2 py-1"
            defaultValue={r.datum || todayISO()}
            onChange={(e) =>
              setDraft((x) => ({
                ...x,
                [r.id]: { ...(x[r.id] || {}), datum: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Von</span>
          <input
            type="time"
            className="border rounded px-2 py-1"
            defaultValue={toHM(r.time_von) || "07:00"}
            onChange={(e) =>
              setDraft((x) => ({
                ...x,
                [r.id]: { ...(x[r.id] || {}), time_von: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[11px] opacity-70">Bis</span>
          <input
            type="time"
            className="border rounded px-2 py-1"
            defaultValue={nowHM()}
            onChange={(e) =>
              setDraft((x) => ({
                ...x,
                [r.id]: { ...(x[r.id] || {}), time_bis: e.target.value },
              }))
            }
          />
        </label>
        <label className="grid gap-1 md:col-span-2">
          <span className="text-[11px] opacity-70">Mitarbeiter (Namen)</span>
          <input
            className="border rounded px-2 py-1"
            placeholder="z. B. David, Max"
            onChange={(e) =>
              setDraft((x) => ({
                ...x,
                [r.id]: { ...(x[r.id] || {}), mitarbeiter: e.target.value },
              }))
            }
          />
        </label>
      </div>
      <label className="grid gap-1">
        <span className="text-[11px] opacity-70">Beschreibung</span>
        <textarea
          className="border rounded px-2 py-1"
          rows={3}
          placeholder="Was wurde zusätzlich erledigt?"
          onChange={(e) =>
            setDraft((x) => ({
              ...x,
              [r.id]: { ...(x[r.id] || {}), beschreibung: e.target.value },
            }))
          }
        />
      </label>

      <div className="flex gap-2">
        <button
          className="border rounded px-3 py-1 bg-white hover:bg-black/5"
          onClick={async () => {
            const x = draft[r.id] || {};
            const payload = {
              einsatz_id: r.id,
              baustelle_id: r.baustelle_id,
              datum: x.datum || r.datum || todayISO(),
              time_von: x.time_von || toHM(r.time_von) || "07:00",
              time_bis: x.time_bis || nowHM(),
              mitarbeiter: (x.mitarbeiter || "").trim(),
              beschreibung: (x.beschreibung || "").trim(),
            };

            const { error } = await supabase()
              .from("einsatz_extra")
              .insert(payload);
            if (error) {
              alert(
                "Konnte Zusatzarbeiten nicht speichern: " + error.message +
                "\n(Tipp: Prüfe RLS-Policy auf public.einsatz_extra)",
              );
              return;
            }
            onSaved();
          }}
          type="button"
        >
          Zusatzarbeit speichern
        </button>
      </div>
    </div>
  );
}
