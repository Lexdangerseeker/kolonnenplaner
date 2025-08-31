// src/pages/api/schedule/generate.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin"; // 3x .. von /schedule/generate.ts

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();

    const {
      baustelle_id,
      kolonne_id,
      start_date,
      bis_datum,
      rhythm_days,
      time_von = "07:00",
      time_bis = "15:30",
      crew = 2,
    } = (req.body ?? {}) as Record<string, any>;

    if (
      !baustelle_id ||
      !kolonne_id ||
      !start_date ||
      !bis_datum ||
      !rhythm_days
    ) {
      return res.status(400).json({ error: "Missing required fields." });
    }

    const start = new Date(start_date);
    const end = new Date(bis_datum);
    const step = Number(rhythm_days);

    if (
      isNaN(start.getTime()) ||
      isNaN(end.getTime()) ||
      step <= 0 ||
      start > end
    ) {
      return res.status(400).json({ error: "Invalid date range or rhythm." });
    }

    // –– Serie aufbauen ––
    const rows: Array<{
      baustelle_id: string | number;
      kolonne_id: string | number;
      datum: string;
      time_von: string;
      time_bis: string;
      crew: number;
      status: "geplant";
    }> = [];

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + step)) {
      const iso = d.toISOString().slice(0, 10);
      rows.push({
        baustelle_id,
        kolonne_id,
        datum: iso,
        time_von,
        time_bis,
        crew,
        status: "geplant",
      });
    }

    if (!rows.length) {
      return res.status(400).json({ error: "No dates in the given range." });
    }

    // –– Option: vorhandene Einsätze im Zeitraum (gleiche Baustelle + Startzeit) ersetzen ––
    const del = await sb
      .from("einsatz")
      .delete()
      .eq("baustelle_id", baustelle_id)
      .eq("time_von", time_von)
      .gte("datum", start_date)
      .lte("datum", bis_datum);

    if (del.error) {
      return res
        .status(502)
        .json({ stage: "delete", supabase_error: del.error });
    }

    // Duplikate (innerhalb derselben Payload) vermeiden
    const seen = new Set<string>();
    const uniqueRows = rows.filter((r) => {
      const key = `${r.baustelle_id}|${r.datum}|${r.time_von}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Insert
    const ins = await sb.from("einsatz").insert(uniqueRows);
    if (ins.error) {
      return res
        .status(502)
        .json({ stage: "insert", supabase_error: ins.error });
    }

    return res
      .status(200)
      .json({ inserted: uniqueRows.length, replaced: true });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err?.message ?? String(err) });
  }
}
