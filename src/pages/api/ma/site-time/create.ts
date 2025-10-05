// src/pages/api/ma/site-time/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

type Body = {
  einsatz_id?: string;
  datum?: string;       // "YYYY-MM-DD"
  time_von?: string;    // "HH:MM"
  time_bis?: string;    // "HH:MM"
  pause_min?: number;   // optional (Minuten)
  crew_size?: number;   // optional (Anzahl Mitarbeitende im Einsatz)
  dauer_hours?: number; // optional (falls direkt Ã¼bergeben)
};

function isISODate(s?: string) {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
function isHM(s?: string) {
  return !!s && /^\d{2}:\d{2}$/.test(s);
}
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const {
      einsatz_id,
      datum,
      time_von,
      time_bis,
      pause_min = 0,
      crew_size = 1,
      dauer_hours,
    } = (req.body ?? {}) as Body;

    if (!einsatz_id) {
      return res.status(400).json({ error: "einsatz_id fehlt" });
    }

    // Datum default: heute (lokal)
    let d = datum;
    if (!isISODate(d)) {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      d = `${y}-${m}-${dd}`;
    }

    // Dauer berechnen (wenn nicht direkt Ã¼bergeben)
    let durH: number | null = null;
    if (typeof dauer_hours === "number" && isFinite(dauer_hours)) {
      durH = clamp(Math.round(dauer_hours * 100) / 100, 0, 24);
    } else if (isHM(time_von) && isHM(time_bis)) {
      const [vh, vm] = time_von.split(":").map(Number);
      const [bh, bm] = time_bis.split(":").map(Number);
      const start = vh * 60 + vm;
      const end = bh * 60 + bm;
      const pause = Math.max(0, Math.floor(Number(pause_min || 0)));
      const mins = end - start - pause;
      if (mins < 0) {
        return res.status(400).json({ error: "time_bis liegt vor time_von oder Pause zu groÃŸ" });
      }
      durH = clamp(Math.round((mins / 60) * 100) / 100, 0, 24);
    }

    const crew = Math.max(1, Math.min(crew_size || 1, 50));

    const sb = getSupabaseAdmin();

    // 1) Zeile in einsatz_arbeitszeit einfÃ¼gen
    const payload: Record<string, any> = {
      einsatz_id,
      datum: d,
      time_von: isHM(time_von) ? time_von : null,
      time_bis: isHM(time_bis) ? time_bis : null,
      pause_min: Math.max(0, Math.floor(Number(pause_min || 0))),
      dauer_hours: typeof durH === "number" ? durH : null,
      crew_size: crew,
    };

    const ins = await sb.from("einsatz_arbeitszeit")
      .insert(payload)
      .select("id")
      .single();

    if (ins.error) {
      return res.status(400).json({ error: ins.error.message });
    }

    // 2) Aggregation fÃ¼r den zugehÃ¶rigen Einsatz neu berechnen
    //    - dauer_total = Summe aller dauer_hours
    //    - ma_stunden_total = Summe (dauer_hours * crew_size)
    const agg = await sb
      .from("einsatz_arbeitszeit")
      .select("dauer_hours, crew_size")
      .eq("einsatz_id", einsatz_id);

    if (agg.error) {
      return res.status(200).json({
        ok: true,
        id: ins.data?.id ?? null,
        warn: "Aggregation fehlgeschlagen: " + agg.error.message,
      });
    }

    let dauer_total = 0;
    let ma_stunden_total = 0;
    for (const r of agg.data || []) {
      const dh = Number(r.dauer_hours || 0);
      const cs = Math.max(1, Number(r.crew_size || 1));
      dauer_total += dh;
      ma_stunden_total += dh * cs;
    }
    // runden
    dauer_total = Math.round(dauer_total * 100) / 100;
    ma_stunden_total = Math.round(ma_stunden_total * 100) / 100;

    // 3) In einsatz schreiben (Felder existieren bei dir bereits)
    const upd = await sb
      .from("einsatz")
      .update({
        dauer_hours: dauer_total,
        mitarbeiterstunden: ma_stunden_total,
      })
      .eq("id", einsatz_id);

    if (upd.error) {
      return res.status(200).json({
        ok: true,
        id: ins.data?.id ?? null,
        warn: "Update einsatz fehlgeschlagen: " + upd.error.message,
      });
    }

    return res.status(200).json({
      ok: true,
      id: ins.data?.id ?? null,
      dauer_hours_total: dauer_total,
      mitarbeiterstunden_total: ma_stunden_total,
    });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
