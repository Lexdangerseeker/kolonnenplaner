import { useState, useMemo } from "react";
function times() {
  const out: string[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      out.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return out;
}
export function EinsatzForm({
  initial,
  onSubmit,
}: {
  initial?: any;
  onSubmit: (v: any) => void;
}) {
  const [von, setVon] = useState(initial?.time_von ?? "07:00");
  const [bis, setBis] = useState(initial?.time_bis ?? "15:30");
  const [crew, setCrew] = useState(initial?.crew_size ?? 2);
  const dauer = useMemo(() => {
    const [vh, vm] = von.split(":").map(Number);
    const [bh, bm] = bis.split(":").map(Number);
    const mins = bh * 60 + bm - (vh * 60 + vm);
    const h = Math.max(mins, 0) / 60;
    return Math.round(h * 4) / 4;
  }, [von, bis]);
  const maStd = useMemo(() => dauer * crew, [dauer, crew]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ time_von: von, time_bis: bis, crew_size: crew });
      }}
      className="grid gap-3"
    >
      <label className="grid gap-1">
        <span>Von</span>
        <select value={von} onChange={(e) => setVon(e.target.value)}>
          {times().map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span>Bis</span>
        <select value={bis} onChange={(e) => setBis(e.target.value)}>
          {times().map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span>Mitarbeiter in Kolonne</span>
        <input
          type="number"
          min={1}
          max={50}
          value={crew}
          onChange={(e) => setCrew(parseInt(e.target.value || "1"))}
        />
      </label>
      <div>
        <strong>Dauer:</strong> {dauer.toFixed(2)} h ·{" "}
        <strong>Mitarbeiterstunden:</strong> {maStd.toFixed(2)} h
      </div>
      <button type="submit">Speichern</button>
    </form>
  );
}
