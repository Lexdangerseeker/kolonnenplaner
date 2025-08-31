// src/pages/m.tsx
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseBrowser";
import { getPublicUrl, uploadEinsatzFoto } from "../lib/storage";

type Row = {
  id: string;
  datum: string;
  time_von: string;
  time_bis: string;
  crew_size: number;
  dauer_hours?: number | null;
  mitarbeiterstunden?: number | null;
  status: "geplant" | "erledigt" | string;
  baustelle?: { nummer?: number | null; name?: string | null } | null;
  work_rs?: boolean;
  work_hs?: boolean;
  work_bp?: boolean;
  work_grau?: boolean;
  work_l?: boolean;
  work_wk?: boolean;
  uploads?: { id: string; storage_key: string }[];
  baustelle_id?: string | null;
};

function fmt(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
function todayISO() {
  return fmt(new Date());
}
function statusColor(status: string, dateISO: string) {
  const C = { green: "#16a34a", yellow: "#f59e0b", red: "#dc2626" } as const;
  if (status === "erledigt") return C.green;
  const now = new Date();
  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dateISO.split("-").map(Number);
  const targetUTC = Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  if (targetUTC < todayUTC) return C.red;
  const diffDays = Math.floor((targetUTC - todayUTC) / 86_400_000);
  if (diffDays > 0 && diffDays <= 3) return C.yellow;
  return C.green;
}

export default function MobileToday() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase()
        .from("einsatz")
        .select(
          `
        id, datum, time_von, time_bis, crew_size, dauer_hours, mitarbeiterstunden, status,
        work_rs, work_hs, work_bp, work_grau, work_l, work_wk,
        baustelle_id,
        baustelle:baustelle_id (nummer,name),
        uploads:upload (id, storage_key)
      `,
        )
        .eq("datum", todayISO())
        .order("time_von", { ascending: true });
      setRows((data || []) as Row[]);
      setLoading(false);
    })();
  }, []);

  async function toggleStatus(r: Row) {
    const next = r.status === "erledigt" ? "geplant" : "erledigt";
    const { error } = await supabase()
      .from("einsatz")
      .update({ status: next })
      .eq("id", r.id);
    if (!error)
      setRows((rs) =>
        rs.map((x) => (x.id === r.id ? { ...x, status: next } : x)),
      );
  }
  async function setWork(r: Row, key: keyof Row, val: boolean) {
    const { error } = await supabase()
      .from("einsatz")
      .update({ [key]: val })
      .eq("id", r.id);
    if (!error)
      setRows((rs) =>
        rs.map((x) => (x.id === r.id ? { ...x, [key]: val } : x)),
      );
  }
  async function handleUpload(r: Row, file: File) {
    await uploadEinsatzFoto({
      einsatzId: r.id,
      baustelleId: r.baustelle_id || "",
      file,
    });
    // Thumbs sofort zeigen:
    const fakeId = `local/${Date.now()}`;
    setRows((rs) =>
      rs.map((x) =>
        x.id === r.id
          ? {
              ...x,
              uploads: [
                ...(x.uploads || []),
                { id: fakeId, storage_key: fakeId },
              ],
            }
          : x,
      ),
    );
  }

  const groups = useMemo(() => {
    const g: Record<string, Row[]> = {};
    for (const r of rows) {
      const key = r.baustelle?.name || "—";
      (g[key] ??= []).push(r);
    }
    return g;
  }, [rows]);

  return (
    <main className="p-3 max-w-3xl mx-auto">
      <h1 className="text-xl font-bold mb-3">Heute: {todayISO()}</h1>
      {loading && <div>Lade…</div>}
      {!loading && rows.length === 0 && <div>Keine Einsätze heute.</div>}

      <div className="grid gap-3">
        {Object.keys(groups).map((name) => {
          const list = groups[name];
          return (
            <section key={name} className="rounded-xl border p-3">
              <h2 className="font-semibold mb-2">{name}</h2>
              <div className="grid gap-3">
                {list.map((r) => {
                  const color = statusColor(r.status, r.datum);
                  return (
                    <div
                      key={r.id}
                      className="rounded border p-3"
                      style={{ borderColor: color }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-sm">
                          <div className="font-medium">
                            {r.time_von}–{r.time_bis} · Crew {r.crew_size}
                          </div>
                          <div className="opacity-70 text-xs">
                            {Number(r.dauer_hours || 0).toFixed(2)} h ·{" "}
                            {Number(r.mitarbeiterstunden || 0).toFixed(2)}{" "}
                            MA-Std
                          </div>
                        </div>
                        <button
                          className="text-xs border rounded px-2 py-1"
                          onClick={() => toggleStatus(r)}
                        >
                          {r.status === "erledigt" ? "→ geplant" : "→ erledigt"}
                        </button>
                      </div>

                      {/* Arbeiten */}
                      <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                        {(
                          [
                            "work_rs",
                            "work_hs",
                            "work_bp",
                            "work_grau",
                            "work_l",
                            "work_wk",
                          ] as (keyof Row)[]
                        ).map((k) => (
                          <label
                            key={String(k)}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="checkbox"
                              checked={!!(r as any)[k]}
                              onChange={(e) => setWork(r, k, e.target.checked)}
                            />
                            <span className="text-[12px] uppercase">
                              {k === "work_rs"
                                ? "RS"
                                : k === "work_hs"
                                  ? "HS"
                                  : k === "work_bp"
                                    ? "BP"
                                    : k === "work_grau"
                                      ? "Grau"
                                      : k === "work_l"
                                        ? "L"
                                        : "WK"}
                            </span>
                          </label>
                        ))}
                      </div>

                      {/* Upload */}
                      <div className="mt-3 flex items-center gap-3">
                        <label className="text-xs border rounded px-2 py-2 cursor-pointer">
                          Foto anhängen
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUpload(r, f);
                              (e.target as HTMLInputElement).value = "";
                            }}
                          />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {(r.uploads || []).map((u) => (
                            <img
                              key={u.id}
                              src={getPublicUrl(u.storage_key)}
                              alt=""
                              className="h-12 w-12 object-cover rounded border"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
