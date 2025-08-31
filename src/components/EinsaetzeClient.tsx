// src/components/EinsaetzeClient.tsx
import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseBrowser";

/* -------- Helpers -------- */
function toHM(v?: string | null) {
  if (!v) return "";
  const s = String(v);
  return s.length >= 5 ? s.slice(0, 5) : s;
}
function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function statusColor(status: string, dateISO: string) {
  const C = { green: "#16a34a", yellow: "#f59e0b", red: "#dc2626" };
  if (status === "erledigt") return C.green;
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = (dateISO || "").split("-").map(Number);
  const tgt = Date.UTC(y || 1970, (m || 1) - 1, d || 1);
  if (tgt < todayUTC) return C.red;
  const diff = Math.floor((tgt - todayUTC) / 86_400_000);
  if (diff > 0 && diff <= 3) return C.yellow;
  return C.green;
}

/* Kürzel-Definitionen für Checkboxen */
const WORK_FIELDS: Array<{ key: keyof any; label: string; title: string }> = [
  { key: "work_rs", label: "RS", title: "Rasenschnitt" },
  { key: "work_hs", label: "HS", title: "Heckenschnitt" },
  { key: "work_ss", label: "SS", title: "Strauchschnitt" },
  { key: "work_bp", label: "BP", title: "Beetpflege" },
  { key: "work_grau", label: "Grau", title: "Grauflächenpflege" },
  { key: "work_l", label: "L", title: "Laub" },
  { key: "work_wk", label: "WK", title: "Wildkraut / Unkraut" },
  { key: "work_muell", label: "M", title: "Müll" },
];

export default function EinsaetzeClient() {
  const sb = useMemo(() => supabase(), []);
  const [all, setAll] = useState<any[]>([]);
  const [kolonnen, setKolonnen] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  /* -------- Loaders -------- */
  async function loadKolonnen() {
    const { data, error } = await sb
      .from("kolonne")
      .select("id, name")
      .order("name");
    if (!error) setKolonnen(data || []);
  }

  async function load() {
    setErr(null);
    // nur offene / geplante Einsätze, älteste zuerst (inkl. Überfällige)
    const { data, error } = await sb
      .from("einsatz")
      .select(
        `
        id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, status,
        work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell,
        fahrer, kolonne_id,
        baustelle:baustelle_id ( id, nummer, name ),
        kolonne:kolonne_id ( id, name )
      `,
      )
      .neq("status", "erledigt")
      .order("datum", { ascending: true })
      .order("time_von", { ascending: true })
      .limit(100); // genug für die Übersicht
    if (error) {
      setErr(error.message);
      return;
    }

    const mapped = (data || []).map((r: any) => ({
      ...r,
      time_von: toHM(r.time_von),
      time_bis: toHM(r.time_bis),
    }));
    setAll(mapped);
    // falls keine explizite Auswahl -> den dringendsten nehmen
    if (!selectedId && mapped[0]) setSelectedId(mapped[0].id);
  }

  useEffect(() => {
    loadKolonnen();
    load();
    const ch = sb
      .channel("rt-einsaetze-ma")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "einsatz" },
        load,
      )
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = selectedId
    ? all.find((r) => r.id === selectedId)
    : all[0] || null;
  const rest = selected ? all.filter((r) => r.id !== selected.id) : all;
  // Pro Baustelle nur den jeweils nächsten offenen Termin
  const restNextPerSite = (() => {
    const pick = new Map<string, any>();
    for (const r of rest) {
      const key = r.baustelle?.id || "unknown";
      const cur = pick.get(key);
      if (!cur) {
        pick.set(key, r);
      } else {
        const a = r.datum || "9999-12-31";
        const b = cur.datum || "9999-12-31";
        if (a < b || (a === b && (r.time_von || "") < (cur.time_von || ""))) {
          pick.set(key, r);
        }
      }
    }
    // hübsch sortieren nach Datum, dann Zeit
    return [...pick.values()].sort(
      (x, y) =>
        (x.datum || "").localeCompare(y.datum || "") ||
        (x.time_von || "").localeCompare(y.time_von || ""),
    );
  })();

  function patchSelected(patch: Record<string, any>) {
    if (!selected) return;
    setAll((prev) =>
      prev.map((r) => (r.id === selected.id ? { ...r, ...patch } : r)),
    );
  }

  async function save(r: any) {
    setSavingId(r.id);
    setMsg(null);
    try {
      const payload: any = {
        datum: r.datum || null,
        time_von: r.time_von || null,
        time_bis: r.time_bis || null,
        crew_size: Number(r.crew_size || 1),
        work_rs: !!r.work_rs,
        work_hs: !!r.work_hs,
        work_ss: !!r.work_ss,
        work_bp: !!r.work_bp,
        work_grau: !!r.work_grau,
        work_l: !!r.work_l,
        work_wk: !!r.work_wk,
        work_muell: !!r.work_muell,
        status: r.status || "geplant",
        fahrer: (r.fahrer ?? "").toString().trim() || null,
        kolonne_id: r.kolonne_id || null,
      };
      const { error } = await sb.from("einsatz").update(payload).eq("id", r.id);
      if (error) throw error;
      setMsg("Gespeichert.");
      await load();
    } catch (e: any) {
      setErr(e?.message || String(e));
    } finally {
      setSavingId(null);
    }
  }

  async function markErledigt(r: any) {
    const { error } = await sb
      .from("einsatz")
      .update({ status: "erledigt" })
      .eq("id", r.id);
    if (error) {
      setErr(error.message);
      return;
    }
    setSelectedId(null);
    await load();
  }

  function postpone(days: number) {
    if (!selected) return;
    const next = addDaysISO(selected.datum || todayISO(), days);
    patchSelected({ datum: next });
  }

  /* -------- Render -------- */
  if (err) return <main className="p-6">Fehler: {err}</main>;
  if (!selected && rest.length === 0)
    return <main className="p-6">Alle Einsätze erledigt 🎉</main>;

  return (
    <main className="p-6 space-y-6">
      <h1 className="text-xl font-bold">Einsätze</h1>
      {msg && (
        <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>
      )}

      {/* Dringendster Einsatz (große Karte) */}
      {selected && (
        <section
          className="p-4 rounded border bg-white"
          style={{
            borderColor: statusColor(selected.status, selected.datum || ""),
            boxShadow: `inset 6px 0 0 0 ${statusColor(selected.status, selected.datum || "")}`,
            background: `${statusColor(selected.status, selected.datum || "")}10`,
          }}
        >
          <div className="text-sm font-medium mb-1">
            {selected.baustelle?.nummer
              ? `${selected.baustelle.nummer} · `
              : ""}
            {selected.baustelle?.name || "—"}
          </div>
          <div className="text-xs opacity-80 mb-3">
            {selected.datum} {selected.time_von}–{selected.time_bis} · Crew{" "}
            {selected.crew_size} · Arbeitszeit:{" "}
            {Number(selected.dauer_hours ?? 0).toFixed(2)} h ·{" "}
            {Number(selected.mitarbeiterstunden ?? 0).toFixed(2)} MA-Std
          </div>

          {/* Editfelder */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm mb-2">
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Datum</span>
              <input
                type="date"
                min={todayISO()}
                value={selected.datum || ""}
                onChange={(e) => patchSelected({ datum: e.target.value })}
                className="border rounded px-2 py-1"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Zeit von</span>
              <input
                type="time"
                value={selected.time_von || ""}
                onChange={(e) => patchSelected({ time_von: e.target.value })}
                className="border rounded px-2 py-1"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Zeit bis</span>
              <input
                type="time"
                value={selected.time_bis || ""}
                onChange={(e) => patchSelected({ time_bis: e.target.value })}
                className="border rounded px-2 py-1"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Crew</span>
              <input
                type="number"
                min={1}
                max={50}
                value={selected.crew_size ?? 1}
                onChange={(e) =>
                  patchSelected({ crew_size: parseInt(e.target.value || "1") })
                }
                className="border rounded px-2 py-1"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Kolonne</span>
              <select
                className="border rounded px-2 py-1"
                value={selected.kolonne_id || ""}
                onChange={(e) =>
                  patchSelected({ kolonne_id: e.target.value || null })
                }
              >
                <option value="">– Kolonne wählen –</option>
                {kolonnen.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="text-[11px] opacity-70">Fahrer</span>
              <input
                className="border rounded px-2 py-1"
                value={selected.fahrer || ""}
                onChange={(e) => patchSelected({ fahrer: e.target.value })}
                placeholder="z. B. Max M."
              />
            </label>
          </div>

          {/* Kürzel */}
          <div className="flex flex-wrap gap-2 text-xs mb-2">
            {WORK_FIELDS.map((wf) => (
              <label
                key={String(wf.key)}
                className="inline-flex items-center gap-1 border rounded px-2 py-1 bg-white/70"
              >
                <input
                  type="checkbox"
                  checked={!!selected[wf.key]}
                  onChange={(e) =>
                    patchSelected({ [wf.key]: e.target.checked })
                  }
                />
                <span title={wf.title}>{wf.label}</span>
              </label>
            ))}
          </div>

          {/* Schnell-Verschieben */}
          <div className="flex flex-wrap gap-2 mb-2">
            <span className="text-xs opacity-70 self-center">Verschieben:</span>
            {[7, 14, 21, 28].map((d) => (
              <button
                key={d}
                onClick={() => postpone(d)}
                className="border rounded px-2 py-1 text-xs bg-white hover:bg-black/5"
              >
                +{d} Tage
              </button>
            ))}
          </div>

          {/* Aktionen */}
          <div className="flex gap-2">
            <button
              onClick={() => save(selected)}
              disabled={savingId === selected.id}
              className="border rounded px-3 py-1 bg-white hover:bg-black/5"
            >
              {savingId === selected.id ? "Speichere…" : "Speichern"}
            </button>
            <button
              onClick={() => markErledigt(selected)}
              className="border rounded px-3 py-1 bg-white hover:bg-black/5 text-xs"
            >
              Als erledigt markieren
            </button>
          </div>
        </section>
      )}

      {/* Nächste Einsätze (kompakte Liste) */}
      {/* Nächste Einsätze (kompakte Liste, je Baustelle nur der nächste) */}
      <section>
        <h2 className="font-semibold mb-2">Nächste Einsätze</h2>
        {restNextPerSite.length === 0 ? (
          <div className="text-sm opacity-70">
            Keine weiteren offenen Einsätze.
          </div>
        ) : (
          <ul className="divide-y rounded border bg-white">
            {restNextPerSite.slice(0, 30).map((r) => (
              <li key={r.id} className="p-3 flex items-center justify-between">
                <div className="text-sm">
                  <div className="font-medium">
                    {r.baustelle?.nummer ? `${r.baustelle.nummer} · ` : ""}
                    {r.baustelle?.name || "—"}
                  </div>
                  <div className="text-xs opacity-80">
                    {r.datum} {r.time_von}–{r.time_bis} · Crew {r.crew_size}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    className="border rounded px-2 py-1 text-xs bg-white hover:bg-black/5"
                    onClick={() => setSelectedId(r.id)}
                  >
                    Öffnen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
