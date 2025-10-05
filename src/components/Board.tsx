import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseBrowser";

type Baustelle = {
  name?: string | null;
  nummer?: number | null;
  adresse?: string | null;
  lat?: number | null;
  lon?: number | null;
};
type Kolonne = { name?: string | null };
type EinsatzRow = {
  id: string;
  datum: string; // yyyy-mm-dd
  time_von: string; // HH:mm
  time_bis: string; // HH:mm
  crew_size: number;
  dauer_hours?: number | null;
  mitarbeiterstunden?: number | null;
  status: "geplant" | "erledigt" | string;
  baustelle?: Baustelle | null;
  kolonne?: Kolonne | null;
};

function statusColor(status: string, dateISO: string) {
  const C = { green: "#16a34a", yellow: "#f59e0b", red: "#dc2626" };
  if (status === "erledigt") return C.green;

  // robuste Tagesdifferenz ohne TZ-Fallen (UTC-Midnight-Vergleich)
  const today = new Date();
  const todayUTC = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const [y, m, d] = dateISO.split("-").map(Number);
  const targetUTC = Date.UTC(y, (m ?? 1) - 1, d ?? 1);

  if (targetUTC < todayUTC) return C.red; // überfällig
  const diffDays = Math.floor((targetUTC - todayUTC) / 86_400_000);
  if (diffDays > 0 && diffDays <= 3) return C.yellow; // 1–3 Tage vorher
  return C.green;
}

export function Board() {
  const [items, setItems] = useState<EinsatzRow[]>([]);

  useEffect(() => {
    const sb = supabase();

    const load = async () => {
      const { data, error } = await sb
        .from("einsatz")
        .select(
          `
          id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, status,
          baustelle:baustelle_id (name, nummer, adresse, lat, lon),
          kolonne:kolonne_id (name)
        `,
        )
        .order("datum", { ascending: true })
        .order("time_von", { ascending: true });
      if (!error) setItems((data || []) as unknown as EinsatzRow[]);
      else console.error("einsatz load error", error);
    };

    load();
    const ch = sb
      .channel("rt-einsatz")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "einsatz" },
        load,
      )
      .subscribe();

    return () => {
      sb.removeChannel(ch);
    };
  }, []);

  const groups = useMemo(() => {
    const acc: Record<string, EinsatzRow[]> = {};
    for (const it of items) {
      const key = it.kolonne?.name ?? "-";
      (acc[key] ||= []).push(it);
    }
    return acc;
  }, [items]);

  const keys = useMemo(() => Object.keys(groups).sort(), [groups]);

  if (!items.length) {
    return <div className="p-6">Noch keine Einsätze vorhanden.</div>;
  }

  return (
    <div className="p-2">
      {/* kleine Legende */}
      <div className="flex gap-4 text-xs mb-3">
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block w-3 h-3 rounded"
            style={{ background: "#16a34a" }}
          />
          grün = ok
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block w-3 h-3 rounded"
            style={{ background: "#f59e0b" }}
          />
          gelb = fällig in ≤ 3 Tagen
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="inline-block w-3 h-3 rounded"
            style={{ background: "#dc2626" }}
          />
          rot = überfällig
        </span>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {keys.map((k) => (
          <div key={k} className="rounded-xl p-3 border">
            <h3 className="font-bold mb-2">Kolonne {k}</h3>
            <ul className="space-y-2">
              {groups[k]?.map((r: EinsatzRow) => {
                const color = statusColor(r.status, r.datum);
                return (
                  <li
                    key={r.id}
                    className="p-2 rounded border"
                    style={{
                      borderColor: color,
                      boxShadow: `inset 6px 0 0 0 ${color}`,
                      backgroundColor: `${color}20`,
                    }}
                  >
                    <div className="text-sm">
                      {r.baustelle?.nummer ? `${r.baustelle.nummer} – ` : ""}
                      {r.baustelle?.name}
                    </div>
                    <div className="text-xs opacity-80">
                      {r.datum} {r.time_von}–{r.time_bis} · Crew {r.crew_size} ·{" "}
                      {Number(r.dauer_hours ?? 0).toFixed(2)} h ·{" "}
                      {Number(r.mitarbeiterstunden ?? 0).toFixed(2)} MA-Std
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
