// src/pages/baustellen.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabaseBrowser";

export default function BaustellenPage() {
  const sb = useMemo(() => supabase(), []);
  const [rows, setRows] = useState<any[]>([]);
  const [stats, setStats] = useState<Record<string, any>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null); // id, die gerade getoggelt wird

  async function loadAll() {
    try {
      setErr(null);

      // 1) Alle Baustellen holen
      const { data: bs, error: bErr } = await sb
        .from("baustelle")
        .select(
          "id, nummer, name, adresse, plz, ort, aktiv, projekt_nr, kunden_nr, durchgaenge",
        )
        .order("nummer", { ascending: true });

      if (bErr) throw bErr;
      setRows(bs || []);

      // 2) Einsätze (für Zähler) holen
      if ((bs || []).length) {
        const { data: es, error: eErr } = await sb
          .from("einsatz")
          .select(
            "id, baustelle_id, status, work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell",
          );
        if (eErr) throw eErr;

        const agg: Record<string, any> = {};
        for (const e of es || []) {
          const k = e.baustelle_id;
          if (!agg[k]) {
            agg[k] = {
              geplant: 0,
              erledigt: 0,
              work_rs: 0,
              work_hs: 0,
              work_ss: 0,
              work_bp: 0,
              work_grau: 0,
              work_l: 0,
              work_wk: 0,
              work_muell: 0,
            };
          }
          const st = (e.status || "").trim();
          if (st === "erledigt") agg[k].erledigt++;
          else agg[k].geplant++;

          const flags = [
            "work_rs",
            "work_hs",
            "work_ss",
            "work_bp",
            "work_grau",
            "work_l",
            "work_wk",
            "work_muell",
          ] as const;
          for (const f of flags) {
            agg[k][f] += (e as any)[f] ? 1 : 0;
          }
        }
        setStats(agg);
      } else {
        setStats({});
      }
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  }

  useEffect(() => {
    loadAll();

    // Echtzeit: sobald in 'einsatz' etwas passiert -> neu laden
    const ch = sb
      .channel("rt-einsatz-agg")
      .on("postgres_changes", { event: "*", schema: "public", table: "einsatz" }, () => {
        // Debounce: kurze Verzögerung, damit mehrere Änderungen zusammenfallen
        clearTimeout((loadAll as any).__t);
        (loadAll as any).__t = setTimeout(() => loadAll(), 250);
      })
      .subscribe();

    return () => {
      sb.removeChannel(ch);
      clearTimeout((loadAll as any).__t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  async function toggleArchiv(id: string, aktiv: boolean) {
    try {
      setBusy(id);
      const { error } = await sb
        .from("baustelle")
        .update({ aktiv: !aktiv })
        .eq("id", id);
      if (error) throw error;
      setRows((prev) =>
        prev.map((b) => (b.id === id ? { ...b, aktiv: !aktiv } : b)),
      );
    } catch (e: any) {
      alert(e?.message || String(e));
    } finally {
      setBusy(null);
    }
  }

  if (err) return <main className="p-6">Fehler: {err}</main>;

  const aktiv = rows.filter((b) => b.aktiv);
  const archiv = rows.filter((b) => !b.aktiv);

  return (
    <main className="p-6 max-w-6xl mx-auto">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Baustellen</h1>
        <nav className="text-sm flex gap-3">
          <Link className="underline" href="/">
            Plan
          </Link>
          <Link className="underline" href="/admin">
            Admin
          </Link>
          <Link className="underline" href="/einsaetze">
            Einsätze
          </Link>
        </nav>
      </header>

      <Section
        title={`Aktive Baustellen (${aktiv.length})`}
        items={aktiv}
        stats={stats}
        onToggle={toggleArchiv}
        busyId={busy}
        toggleLabel="Archivieren"
      />

      <div className="h-8" />

      <Section
        title={`Abgeschlossen (Archiv) (${archiv.length})`}
        items={archiv}
        stats={stats}
        onToggle={toggleArchiv}
        busyId={busy}
        toggleLabel="Reaktivieren"
      />
    </main>
  );
}

function Section({
  title,
  items,
  stats,
  onToggle,
  busyId,
  toggleLabel,
}: {
  title: string;
  items: any[];
  stats: Record<string, any>;
  onToggle: (id: string, aktiv: boolean) => void;
  busyId: string | null;
  toggleLabel: string;
}) {
  return (
    <section className="rounded-xl border p-4">
      <h2 className="font-semibold mb-3">{title}</h2>
      {items.length === 0 && (
        <div className="text-sm opacity-70">Keine Einträge.</div>
      )}
      <ul className="grid md:grid-cols-2 gap-3">
        {items.map((b) => {
          const s = stats[b.id] || {};
          return (
            <li key={b.id} className="border rounded p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">
                    {b.nummer ? `${b.nummer} · ` : ""}
                    {b.name}
                  </div>
                  <div className="text-xs opacity-80">
                    {b.adresse ? `${b.adresse}, ` : ""}
                    {b.plz} {b.ort}
                  </div>
                  <div className="text-xs mt-1">
                    {b.projekt_nr && (
                      <span className="mr-3">
                        Projekt: <strong>{b.projekt_nr}</strong>
                      </span>
                    )}
                    {b.kunden_nr && (
                      <span>
                        Kunde: <strong>{b.kunden_nr}</strong>
                      </span>
                    )}
                    {typeof b.durchgaenge === "number" && (
                      <span className="ml-3">
                        Durchgänge: <strong>{b.durchgaenge}</strong>
                      </span>
                    )}
                  </div>
                </div>
                <button
                  className="text-xs border rounded px-2 py-1"
                  onClick={() => onToggle(b.id, b.aktiv)}
                  disabled={busyId === b.id}
                  title={
                    b.aktiv ? "In Archiv verschieben" : "Wieder aktivieren"
                  }
                >
                  {busyId === b.id ? "…" : toggleLabel}
                </button>
              </div>

              {/* Zähler */}
              <div className="mt-3 text-xs">
                <div className="opacity-80 mb-1">
                  Geplant: <strong>{s.geplant ?? 0}</strong> · Erledigt:{" "}
                  <strong>{s.erledigt ?? 0}</strong>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge label="RS" title="Rasenschnitt" value={s.work_rs ?? 0} />
                  <Badge label="HS" title="Heckenschnitt" value={s.work_hs ?? 0} />
                  <Badge label="SS" title="Strauchschnitt" value={s.work_ss ?? 0} />
                  <Badge label="BP" title="Beetpflege" value={s.work_bp ?? 0} />
                  <Badge label="Grau" title="Grauflächenpflege" value={s.work_grau ?? 0} />
                  <Badge label="L" title="Laub entfernt" value={s.work_l ?? 0} />
                  <Badge label="WK" title="Wildkraut" value={s.work_wk ?? 0} />
                  <Badge label="M" title="Müll" value={s.work_muell ?? 0} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Badge({
  label,
  title,
  value,
}: {
  label: string;
  title: string;
  value: number;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 border rounded px-2 py-0.5"
      title={title}
    >
      <span className="text-[11px]">{label}</span>
      <span className="text-[11px] font-mono">{value}</span>
    </span>
  );
}
