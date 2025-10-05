// src/pages/api/schedule/plan_year.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE!; // ← korrigiert

function firstMonday(year: number) {
  const d = new Date(Date.UTC(year, 0, 1));
  const day = d.getUTCDay();
  const delta = day === 0 ? 1 : day === 1 ? 0 : 8 - day;
  d.setUTCDate(d.getUTCDate() + delta);
  return d;
}
function addDaysUTC(d: Date, n: number) {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
}
function isoUTC(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const {
    year,
    time_von = "07:00",
    time_bis = "15:30",
    crew_size = 2,
    kolonne_id = null,
  } = req.body || {};

  if (!year || typeof year !== "number") {
    res.status(400).json({ error: "year (number) ist erforderlich" });
    return;
  }

  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: baus, error: bErr } = await sb
    .from("baustelle")
    .select("id, plz, durchgaenge, rhythm_days, aktiv")
    .eq("aktiv", true);

  if (bErr) {
    res.status(502).json({ stage: "load_baustelle", error: bErr.message });
    return;
  }

  const jan1 = new Date(Date.UTC(year, 0, 1));
  const dec31 = new Date(Date.UTC(year, 11, 31));
  const base = firstMonday(year);

  const rows: any[] = [];
  for (const b of baus || []) {
    const dg = Number(b.durchgaenge || 0);
    const interval = dg > 0 ? Math.max(7, Math.round(365 / dg)) : b.rhythm_days || 14;

    const plzPrefix = parseInt((b.plz || "").slice(0, 2) || "0", 10);
    const offset = isFinite(plzPrefix) ? plzPrefix % interval : 0;

    let d = addDaysUTC(base, offset);
    while (d <= dec31) {
      if (d >= jan1) {
        rows.push({
          baustelle_id: b.id,
          kolonne_id,
          datum: isoUTC(d),
          time_von,
          time_bis,
          crew_size,
          status: "geplant",
        });
      }
      d = addDaysUTC(d, interval);
    }
  }

  let inserted = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const ins = await sb.from("einsatz").insert(chunk);
    if (ins.error) {
      const msg = ins.error.message || "";
      if (!msg.includes("uniq_einsatz_bau_datum_von")) {
        res.status(502).json({ stage: "insert", error: ins.error.message, at: i });
        return;
      }
    } else {
      inserted += chunk.length;
    }
  }

  res.status(200).json({ planned: inserted, totalCandidates: rows.length });
}
