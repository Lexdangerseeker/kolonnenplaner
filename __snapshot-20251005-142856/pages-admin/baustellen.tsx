// src/pages/admin/baustellen.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabaseBrowser";

const T = {
  box: "rounded-xl border p-4 mb-6",
  lbl: "text-sm font-medium",
  inp: "border rounded px-2 py-1",
  btn: "border rounded px-3 py-1 hover:bg-black/5",
};

type Baustelle = {
  id: string;
  nummer: string | null;
  name: string;
  adresse: string | null;
  plz: string | null;
  ort: string | null;
  projekt_nr: string | null;
  kunden_nr: string | null;
  durchgaenge: number | null;
  rhythm_days: number | null;
  start_date: string | null;
  aktiv: boolean | null;
};

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export default function AdminBaustellenPage() {
  const sb = useMemo(() => supabase(), []);
  const [aktiv, setAktiv] = useState<Baustelle[]>([]);
  const [archiv, setArchiv] = useState<Baustelle[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // form state
  const [bName, setBName] = useState("");
  const [bAdr, setBAdr] = useState("");
  const [bPlz, setBPlz] = useState("");
  const [bOrt, setBOrt] = useState("");
  const [bProjekt, setBProjekt] = useState("");
  const [bKunde, setBKunde] = useState("");
  const [bDurch, setBDurch] = useState<number | "">("");
  const [bRhythm, setBRhythm] = useState<number | "">("");
  const [bStart, setBStart] = useState(todayISO());
  const [loading, setLoading] = useState(false);

  // --- NEU: optionaler Typ-Filter aus der URL (?typ=bautechnik|winterdienst|allgemein)
  const [typFilter, setTypFilter] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const t = new URLSearchParams(window.location.search).get("typ");
        const ok = t === "bautechnik" || t === "winterdienst" || t === "allgemein";
        setTypFilter(ok ? t : null);
      }
    } catch {}
  }, []);

  function typeOf(b: any): string | null {
    // nutzt spätere Spalte b.typ; solange nicht vorhanden -> null
    return (b && (b as any).typ) ? String((b as any).typ) : null;
  }
  function filt(list: Baustelle[]): Baustelle[] {
    if (!typFilter) return list;
    return list.filter((b) => typeOf(b) === typFilter);
  }

  async function load() {
    const { data, error } = await sb
      .from("baustelle")
      .select(
        "id, nummer, name, adresse, plz, ort, projekt_nr, kunden_nr, durchgaenge, rhythm_days, start_date, aktiv",
      )
      .order("name");
    if (error) return;
    const all = (data as Baustelle[]) || [];
    setAktiv(all.filter((b) => b.aktiv !== false));
    setArchiv(all.filter((b) => b.aktiv === false));
  }

  useEffect(() => {
    load();
  }, []);

  async function createBaustelle(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setLoading(true);
    try {
      const { error } = await sb.from("baustelle").insert({
        name: bName.trim(),
        adresse: bAdr.trim() || null,
        plz: bPlz.trim() || null,
        ort: bOrt.trim() || null,
        projekt_nr: bProjekt.trim() || null,
        kunden_nr: bKunde.trim() || null,
        durchgaenge: bDurch === "" ? null : Number(bDurch),
        rhythm_days: bRhythm === "" ? null : Number(bRhythm),
        start_date: bStart,
        aktiv: true,
      });
      if (error) throw error;
      setBName("");
      setBAdr("");
      setBPlz("");
      setBOrt("");
      setBProjekt("");
      setBKunde("");
      setBDurch("");
      setBRhythm("");
      setBStart(todayISO());
      await load();
      setMsg("Baustelle angelegt.");
    } catch (err: any) {
      setMsg("Fehler: " + (err.message || String(err)));
    } finally {
      setLoading(false);
    }
  }

  async function toggleAktiv(id: string) {
    const b = [...aktiv, ...archiv].find((x) => x.id === id);
    if (!b) return;
    const { error } = await sb
      .from("baustelle")
      .update({ aktiv: !b.aktiv })
      .eq("id", id);
    if (!error) {
      await load();
      setMsg(!b.aktiv ? "Reaktiviert." : "Archiviert.");
    }
  }

  async function saveEdit(b: Baustelle) {
    const { id, ...rest } = b;
    const { error } = await sb.from("baustelle").update(rest).eq("id", id);
    if (!error) {
      await load();
      setMsg("Gespeichert.");
    }
  }

  async function hardDelete(id: string) {
    if (!confirm("Wirklich endgÃ¼ltig lÃ¶schen? (inkl. EinsÃ¤tze)")) return;
    const eDel = await sb.from("einsatz").delete().eq("baustelle_id", id);
    if (eDel.error)
      return setMsg("Fehler beim LÃ¶schen der EinsÃ¤tze: " + eDel.error.message);
    const bDel = await sb.from("baustelle").delete().eq("id", id);
    if (bDel.error)
      return setMsg("Fehler beim LÃ¶schen der Baustelle: " + bDel.error.message);
    await load();
    setMsg("EndgÃ¼ltig gelÃ¶scht.");
  }

  return (
    <main className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Admin Â· Baustellen</h1>
        <nav className="text-sm flex gap-3">
          <Link href="/admin">Zur Admin-Startseite</Link>
          <Link href="/admin/mitarbeiter">Mitarbeiter</Link>
        </nav>
      </div>
      {typFilter && (
        <div className="text-xs p-2 rounded border bg-yellow-50 mb-3">
          Filter: Typ <strong>{typFilter}</strong>. {aktiv.concat(archiv).every((b:any)=>!("typ" in b)) ? "Hinweis: Spalte \"typ\" noch nicht in der Tabelle – Anzeige ggf. ohne Filter." : ""}
        </div>
      )}

      {msg && (
        <div className="text-sm p-2 rounded border bg-yellow-50 mb-4">
          {msg}
        </div>
      )}

      <section className={T.box}>
        <h2 className="font-semibold mb-3">Baustelle anlegen</h2>
        <form onSubmit={createBaustelle} className="grid md:grid-cols-3 gap-3">
          <label className="grid gap-1">
            <span className={T.lbl}>Name*</span>
            <input
              required
              className={T.inp}
              value={bName}
              onChange={(e) => setBName(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Adresse</span>
            <input
              className={T.inp}
              value={bAdr}
              onChange={(e) => setBAdr(e.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1">
              <span className={T.lbl}>PLZ</span>
              <input
                className={T.inp}
                value={bPlz}
                onChange={(e) => setBPlz(e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              <span className={T.lbl}>Ort</span>
              <input
                className={T.inp}
                value={bOrt}
                onChange={(e) => setBOrt(e.target.value)}
              />
            </label>
          </div>

          <label className="grid gap-1">
            <span className={T.lbl}>Projekt-Nr.</span>
            <input
              className={T.inp}
              value={bProjekt}
              onChange={(e) => setBProjekt(e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Kunden-Nr.</span>
            <input
              className={T.inp}
              value={bKunde}
              onChange={(e) => setBKunde(e.target.value)}
            />
          </label>

          <label className="grid gap-1">
            <span className={T.lbl}>DurchgÃ¤nge/Jahr</span>
            <input
              className={T.inp}
              type="number"
              min={0}
              value={bDurch}
              onChange={(e) =>
                setBDurch(e.target.value === "" ? "" : Number(e.target.value))
              }
            />
          </label>
          <label className="grid gap-1">
            <span className={T.lbl}>Rhythmus (Tage)</span>
            <select
              className={T.inp}
              value={bRhythm}
              onChange={(e) =>
                setBRhythm(
                  e.target.value === "" ? "" : parseInt(e.target.value, 10),
                )
              }
            >
              <option value="">â€” kein Rhythmus â€”</option>
              <option value="14">alle 14 Tage</option>
              <option value="21">alle 21 Tage</option>
              <option value="28">alle 28 Tage</option>
            </select>
          </label>

          <label className="grid gap-1">
            <span className={T.lbl}>Starttermin</span>
            <input
              className={T.inp}
              type="date"
              value={bStart}
              onChange={(e) => setBStart(e.target.value)}
            />
          </label>

          <div className="md:col-span-3">
            <button className={T.btn} disabled={loading} type="submit">
              {loading ? "Speichereâ€¦" : "Baustelle anlegen"}
            </button>
          </div>
        </form>
      </section>

      <BaustellenList
        title="Baustellen (aktiv)"
        rows={filt(aktiv)}
        onToggle={toggleAktiv}
        onSave={saveEdit}
        onHardDelete={hardDelete}
      />

      <BaustellenList
        title="Baustellen (archiviert)"
        rows={filt(archiv)}
        onToggle={toggleAktiv}
        onSave={saveEdit}
        onHardDelete={hardDelete}
      />
    </main>
  );
}

function BaustellenList({
  title,
  rows,
  onToggle,
  onSave,
  onHardDelete,
}: {
  title: string;
  rows: Baustelle[];
  onToggle: (id: string) => Promise<void>;
  onSave: (b: Baustelle) => Promise<void>;
  onHardDelete: (id: string) => Promise<void>;
}) {
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Baustelle | null>(null);

  function start(b: Baustelle) {
    setEditId(b.id);
    setDraft({ ...b });
  }
  function cancel() {
    setEditId(null);
    setDraft(null);
  }

  async function save() {
    if (draft) {
      await onSave(draft);
      setEditId(null);
      setDraft(null);
    }
  }

  return (
    <section className={T.box}>
      <h2 className="font-semibold mb-3">{title}</h2>
      {rows.length === 0 ? (
        <div className="text-sm opacity-70">Keine EintrÃ¤ge.</div>
      ) : (
        <ul className="divide-y">
          {rows.map((b) => {
            const editing = editId === b.id;
            if (!editing) {
              return (
                <li
                  key={b.id}
                  className="py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2"
                >
                  <div>
                    <div className="font-medium">
                      {b.nummer ? `${b.nummer} Â· ` : ""}
                      {b.name}
                    </div>
                    <div className="text-xs opacity-80">
                      {b.adresse || ""} {b.plz || ""} {b.ort || ""}
                      {(b.projekt_nr || b.kunden_nr) && (
                        <>
                          {" "}
                          Â· PN: {b.projekt_nr || "â€”"} Â· KN: {b.kunden_nr || "â€”"}
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button className={T.btn} onClick={() => start(b)}>
                      Bearbeiten
                    </button>
                    <button className={T.btn} onClick={() => onToggle(b.id)}>
                      {b.aktiv === false ? "Reaktivieren" : "Archivieren"}
                    </button>
                    {b.aktiv === false && (
                      <button
                        className={T.btn + " text-red-600"}
                        onClick={() => onHardDelete(b.id)}
                      >
                        EndgÃ¼ltig lÃ¶schen
                      </button>
                    )}
                  </div>
                </li>
              );
            }

            return (
              <li key={b.id} className="py-3 space-y-2">
                <div className="grid md:grid-cols-3 gap-2">
                  <input
                    className={T.inp}
                    value={draft?.name || ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        name: e.target.value,
                      }))
                    }
                    placeholder="Name"
                  />
                  <input
                    className={T.inp}
                    value={draft?.adresse || ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        adresse: e.target.value,
                      }))
                    }
                    placeholder="Adresse"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      className={T.inp}
                      value={draft?.plz || ""}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...(d as Baustelle),
                          plz: e.target.value,
                        }))
                      }
                      placeholder="PLZ"
                    />
                    <input
                      className={T.inp}
                      value={draft?.ort || ""}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...(d as Baustelle),
                          ort: e.target.value,
                        }))
                      }
                      placeholder="Ort"
                    />
                  </div>
                  <input
                    className={T.inp}
                    value={draft?.projekt_nr || ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        projekt_nr: e.target.value,
                      }))
                    }
                    placeholder="Projekt-Nr."
                  />
                  <input
                    className={T.inp}
                    value={draft?.kunden_nr || ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        kunden_nr: e.target.value,
                      }))
                    }
                    placeholder="Kunden-Nr."
                  />
                  <input
                    className={T.inp}
                    type="number"
                    value={draft?.durchgaenge ?? ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        durchgaenge:
                          e.target.value === "" ? null : Number(e.target.value),
                      }))
                    }
                    placeholder="DurchgÃ¤nge/Jahr"
                  />
                  <select
                    className={T.inp}
                    value={draft?.rhythm_days ?? ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        rhythm_days:
                          e.target.value === ""
                            ? null
                            : parseInt(e.target.value, 10),
                      }))
                    }
                  >
                    <option value="">â€” kein Rhythmus â€”</option>
                    <option value="14">alle 14 Tage</option>
                    <option value="21">alle 21 Tage</option>
                    <option value="28">alle 28 Tage</option>
                  </select>
                  <input
                    className={T.inp}
                    type="date"
                    value={draft?.start_date || ""}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...(d as Baustelle),
                        start_date: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="flex gap-2">
                  <button className={T.btn} onClick={save}>
                    Speichern
                  </button>
                  <button className={T.btn} onClick={cancel}>
                    Abbrechen
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

