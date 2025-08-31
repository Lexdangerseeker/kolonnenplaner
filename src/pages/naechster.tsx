// src/pages/naechster.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../lib/supabaseBrowser";

const END_DATE = "2025-12-20";

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function statusColor(status: string, dateISO: string) {
  const C = { green: "#16a34a", yellow: "#f59e0b", red: "#dc2626" } as const;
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

// Minimale Row-Typisierung
type Row = {
  id: string | number;
  datum: string;
  time_von?: string;
  time_bis?: string;
  crew?: number;
  crew_size?: number;
  dauer_hours?: number | string;
  mitarbeiterstunden?: number | string;
  status?: string;
  baustelle_id?: string | number;
  baustelle?:
    | {
        id?: string | number;
        name?: string;
        nummer?: string;
        projekt_nr?: string;
        kunden_nr?: string;
      }
    | Array<{
        id?: string | number;
        name?: string;
        nummer?: string;
        projekt_nr?: string;
        kunden_nr?: string;
      }>;
  kolonne?: { name?: string } | Array<{ name?: string }>;
  [k: string]: any;
};

export default function NaechsterPage() {
  const sb = useMemo(() => supabase(), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setErr(null);
        const { data, error } = await sb
          .from("einsatz")
          .select(
            `
            id, datum, time_von, time_bis, crew, crew_size, dauer_hours, mitarbeiterstunden, status,
            baustelle_id,
            baustelle:baustelle_id (id, name, nummer, projekt_nr, kunden_nr),
            kolonne:kolonne_id (name)
          `,
          )
          .gte("datum", todayISO())
          .lte("datum", END_DATE)
          .order("datum", { ascending: true })
          .order("time_von", { ascending: true });

        if (error) throw error;

        const list = (data ?? []) as Row[];

        // Pro Baustelle nur den ERSTEN (nächsten) nehmen (robust: baustelle kann Array oder Objekt sein)
        const seen = new Set<string>();
        const nextPerSite: Row[] = [];
        for (const r of list) {
          const bs = Array.isArray(r.baustelle) ? r.baustelle[0] : r.baustelle;
          const rawKey = (bs?.id ?? r.baustelle_id) as
            | string
            | number
            | undefined;
          if (rawKey == null) continue;
          const key = String(rawKey);
          if (!seen.has(key)) {
            seen.add(key);
            nextPerSite.push(r);
          }
        }
        setRows(nextPerSite);
      } catch (e: any) {
        setErr(e?.message || String(e));
      }
    })();
  }, [sb]);

  if (err) return <main className="p-6">Fehler: {err}</main>;

  return (
    <main className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">
          Nächste Durchgänge (pro Baustelle)
        </h1>
        <nav className="text-sm flex gap-3">
          <Link href="/">Start</Link>
          <Link href="/admin">Admin</Link>
          <Link href="/einsaetze">Alle Einsätze</Link>
        </nav>
      </div>

      {!rows.length && <div>Keine künftigen Einsätze gefunden.</div>}

      <ul className="space-y-2">
        {rows.map((r) => {
          const color = statusColor(r.status ?? "", r.datum);
          const bs = Array.isArray(r.baustelle) ? r.baustelle[0] : r.baustelle;
          const kol = Array.isArray(r.kolonne) ? r.kolonne[0] : r.kolonne;
          const crewVal = (r.crew_size ?? r.crew ?? 0) as number;
          const dauer = Number(r.dauer_hours ?? 0);
          const maStd = Number(r.mitarbeiterstunden ?? 0);

          return (
            <li
              key={String(r.id)}
              className="p-2 rounded border"
              style={{
                borderColor: color,
                boxShadow: `inset 6px 0 0 0 ${color}`,
                background: `${color}20`,
              }}
            >
              <div className="text-sm font-medium">
                {bs?.nummer ? `${bs.nummer} · ` : ""}
                {bs?.name}
              </div>
              <div className="text-xs opacity-80">
                {(bs?.projekt_nr || bs?.kunden_nr) && (
                  <>
                    PN: {bs?.projekt_nr ?? "—"} · KN: {bs?.kunden_nr ?? "—"}{" "}
                    ·{" "}
                  </>
                )}
                {kol?.name ? `Kolonne ${kol.name} · ` : ""}
                {r.datum} {r.time_von}–{r.time_bis} · Crew {crewVal} ·{" "}
                {dauer.toFixed(2)} h · {maStd.toFixed(2)} MA-Std
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
