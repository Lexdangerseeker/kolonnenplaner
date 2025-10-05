import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabaseBrowser";

/* ---------------- Helpers ---------------- */
function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}
function addDaysISO(iso:string, days:number) {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
function cmpISO(a?: string | null, b?: string | null) {
  return String(a ?? "").localeCompare(String(b ?? ""));
}
function de(iso?: string | null) {
  if (!iso) return "â€”";
  const [y,m,d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
function colorForDue(dueISO?: string | null, override?: string | null) {
  const C = { green:"#16a34a", yellow:"#f59e0b", red:"#dc2626" } as const;
  if (override === "red") return C.red;
  if (!dueISO) return C.green;
  const t = todayISO();
  const a = new Date(dueISO + "T00:00:00Z").getTime();
  const b = new Date(t + "T00:00:00Z").getTime();
  const diff = Math.floor((a - b) / 86_400_000);
  if (diff < 0) return C.red;
  if (diff <= 3) return C.yellow;
  return C.green;
}

/* ------------- Types -------------- */
type Baustelle = {
  id: string;
  nummer?: string | number | null;
  name: string;
  aktiv?: boolean | null;
  start_date?: string | null;
  rhythm_days?: number | null;
  ampel_override?: "red" | "yellow" | null;
};
type Einsatz = { baustelle_id: string; datum: string; status: string | null };
type Row = {
  site: Baustelle;
  first_date: string | null;   // min(start_date, frÃ¼hester Einsatz)
  last_done: string | null;    // letzter erledigter Einsatz (Fallback: start_date)
  next_due: string | null;     // last_done + rhythm_days
  color: string;               // Ampel-Farbe
};

/* ---------------- Page ------------------ */
export default function AdminAmpelPage() {
  const sb = useMemo(() => supabase(), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string|null>(null);
  const [msg, setMsg] = useState<string|null>(null);
  const [busyGenAll, setBusyGenAll] = useState(false);
  const [busySite, setBusySite] = useState<string|null>(null);

  async function load() {
    setErr(null); setMsg(null);

    // 1) Baustellen holen
    const bq = await sb
      .from("baustelle")
      .select("id, nummer, name, aktiv, start_date, rhythm_days, ampel_override")
      .order("nummer", { ascending: true });
    if (bq.error) { setErr(bq.error.message); return; }
    const sites = (bq.data || []) as Baustelle[];
    if (sites.length === 0) { setRows([]); return; }

    const ids = sites.map(s => s.id);

    // 2) Alle EinsÃ¤tze dieser Baustellen (nur Datum + Status reicht)
    const eq = await sb
      .from("einsatz")
      .select("baustelle_id, datum, status")
      .in("baustelle_id", ids);
    if (eq.error && eq.error.code !== "PGRST116") { setErr(eq.error.message); return; }
    const eins = (eq.data || []) as Einsatz[];

    // Maps: frÃ¼hester Einsatz, letzter erledigter Einsatz
    const earliest = new Map<string, string>();
    const lastDone = new Map<string, string>();
    for (const e of eins) {
      const sid = e.baustelle_id;
      const curE = earliest.get(sid);
      if (!curE || e.datum < curE) earliest.set(sid, e.datum);
      if ((e.status || "") === "erledigt") {
        const curD = lastDone.get(sid);
        if (!curD || e.datum > curD) lastDone.set(sid, e.datum);
      }
    }

    // 3) Zeilen bauen
    const out: Row[] = [];
    for (const s of sites) {
      const first = (() => {
        const a = s.start_date || null;
        const b = earliest.get(s.id) || null;
        if (a && b) return a < b ? a : b;
        return a || b || null;
      })();

      const ld = lastDone.get(s.id) || s.start_date || null;

      let next_due: string | null = null;
      if (s.rhythm_days && s.rhythm_days > 0 && ld) {
        next_due = addDaysISO(ld, s.rhythm_days);
      }
      const col = colorForDue(next_due, s.ampel_override || null);

      out.push({ site: s, first_date: first, last_done: ld, next_due, color: col });
    }

    // Sort: rot -> gelb -> grÃ¼n, dann by next_due, dann nummer
    const rank: Record<string, number> = { "#dc2626":0, "#f59e0b":1, "#16a34a":2 };
    out.sort((a,b) =>
      (rank[a.color]-rank[b.color]) ||
      cmpISO(a.next_due, b.next_due) ||
      String(a.site.nummer ?? "").localeCompare(String(b.site.nummer ?? ""))
    );

    setRows(out);
  }

  useEffect(()=>{ load(); },[]);

  async function genAll() {
    try {
      setBusyGenAll(true); setMsg(null);
      const r = await fetch(`/api/admin/einsaetze/generate?daysForward=90`, { method: "GET" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Generieren.");
      setMsg(`Generiert: ${js?.count?.created ?? 0}, Ã¼bersprungen: ${js?.count?.skipped ?? 0}`);
      await load();
    } catch(e:any) { setErr(e?.message || String(e)); }
    finally { setBusyGenAll(false); }
  }

  async function genOne(siteId: string) {
    try {
      setBusySite(siteId); setMsg(null);
      const r = await fetch(`/api/admin/einsaetze/generate?site=${encodeURIComponent(siteId)}&daysForward=90&forceOne=1`, { method: "GET" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Generieren.");
      setMsg(`Baustelle: erstellt ${js?.count?.created ?? 0}, Ã¼bersprungen ${js?.count?.skipped ?? 0}`);
      await load();
    } catch(e:any) { setErr(e?.message || String(e)); }
    finally { setBusySite(null); }
  }

  async function setRed(siteId: string, makeRed: boolean) {
    try {
      setBusySite(siteId); setMsg(null);
      const r = await fetch(`/api/admin/baustelle/ampel`, {
        method: "POST",
        headers: { "Content-Type":"application/json" },
        body: JSON.stringify({ id: siteId, override: makeRed ? "red" : null }),
      });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Fehler beim Setzen der Ampel.");
      await load();
    } catch(e:any) { setErr(e?.message || String(e)); }
    finally { setBusySite(null); }
  }

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Baustellen Â· Ampel</h1>
        <nav className="flex gap-3 text-sm">
          <Link href="/">Plan</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/admin/mitarbeiter">Mitarbeiter</Link>
          <Link href="/baustellen">Baustellen</Link>
          <Link href="/einsaetze">EinsÃ¤tze</Link>
          <Link href="/admin/statistik">Statistik</Link>
          <Link href="/admin/ampel">Ampel</Link>
        </nav>
      </header>

      {err && <div className="text-sm p-2 rounded border bg-red-50">{err}</div>}
      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}

      <section className="rounded-xl border p-4 bg-white">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Gesamt</h2>
          <button
            className="border rounded px-3 py-1 text-sm hover:bg-black/5"
            onClick={genAll}
            disabled={busyGenAll}
            title="Fehlende EinsÃ¤tze (90 Tage) fÃ¼r alle aktiven Baustellen erzeugen"
          >
            {busyGenAll ? "Generiereâ€¦" : "Alle Termine generieren (90 Tage)"}
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="text-sm opacity-70">Keine Baustellen.</div>
        ) : (
          <ul className="grid md:grid-cols-2 gap-3">
            {rows.map((r) => {
              const s = r.site;
              return (
                <li key={s.id} className="border rounded p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">
                        {s.nummer ? `${s.nummer} Â· ` : ""}{s.name}
                        {s.aktiv === false && (
                          <span className="ml-2 text-xs px-2 py-0.5 border rounded">inaktiv</span>
                        )}
                      </div>
                      <div className="text-xs opacity-80">
                        Erstes Datum: <strong>{de(r.first_date)}</strong>
                        {" Â· "}Letzter Durchgang: <strong>{de(r.last_done)}</strong>
                        {" Â· "}
                        Rhythmus: <strong>{s.rhythm_days ?? "â€”"}{s.rhythm_days ? " Tage" : ""}</strong>
                      </div>
                      <div className="text-xs mt-1">
                        NÃ¤chste FÃ¤lligkeit: <strong>{de(r.next_due)}</strong>
                      </div>
                    </div>

                    <span
                      className="inline-block w-3.5 h-3.5 rounded-full border self-start"
                      style={{ background: r.color, borderColor: r.color }}
                      title={`Ampel: ${r.color === "#dc2626" ? "Rot" : r.color==="#f59e0b" ? "Gelb" : "GrÃ¼n"}`}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="border rounded px-3 py-1 text-xs hover:bg-black/5"
                      onClick={() => genOne(s.id)}
                      disabled={busySite === s.id}
                      title="Sofort einen Termin erzeugen (90 Tage Fenster)"
                    >
                      {busySite === s.id ? "â€¦" : "Termin generieren"}
                    </button>

                    {s.ampel_override === "red" ? (
                      <button
                        className="border rounded px-3 py-1 text-xs hover:bg-black/5"
                        onClick={() => setRed(s.id, false)}
                        disabled={busySite === s.id}
                        title="Manuelles Rot aufheben"
                      >
                        Manuelles Rot aufheben
                      </button>
                    ) : (
                      <button
                        className="border rounded px-3 py-1 text-xs hover:bg-black/5"
                        onClick={() => setRed(s.id, true)}
                        disabled={busySite === s.id}
                        title="Ampel manuell auf Rot setzen (PrioritÃ¤t)"
                      >
                        Ampel auf Rot setzen
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
