// src/pages/api/ma/update.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";

const BOOL_FIELDS = [
  "work_rs",
  "work_hs",
  "work_ss",
  "work_bp",
  "work_grau",
  "work_l",
  "work_wk",
  "work_muell",
];
const NUM_FIELDS = ["dauer_hours", "mitarbeiterstunden", "crew_size"];
const STR_FIELDS = [
  "status",
  "fahrer",
  "kolonne_id",
  "datum",
  "time_von",
  "time_bis",
];

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    const { t, id, patch } = (req.body ?? {}) as {
      t?: string; // 4-stelliger PIN
      id?: string | number;
      patch?: Record<string, any>;
    };

    // PIN prüfen (optional, wenn in .env gesetzt)
    const PIN = (process.env.MA_PUBLIC_PIN ?? "").trim();
    if (PIN) {
      if (!/^\d{4}$/.test(PIN)) {
        return res
          .status(500)
          .json({ error: "Server: MA_PUBLIC_PIN muss 4-stellig sein." });
      }
      if (!/^\d{4}$/.test(t ?? "")) {
        return res.status(401).json({ error: "PIN fehlt/ungültig." });
      }
      if (t !== PIN) {
        return res.status(401).json({ error: "PIN falsch." });
      }
    }

    if (!id) return res.status(400).json({ error: "id fehlt." });
    if (!patch || typeof patch !== "object") {
      return res.status(400).json({ error: "patch fehlt." });
    }

    // Nur erlaubte Felder übernehmen
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (BOOL_FIELDS.includes(k)) clean[k] = Boolean(v);
      else if (NUM_FIELDS.includes(k)) {
        const n = Number(v);
        if (Number.isFinite(n)) clean[k] = n;
      } else if (STR_FIELDS.includes(k)) {
        clean[k] = v === null || v === undefined ? null : String(v);
      }
    }

    if (!Object.keys(clean).length) {
      return res
        .status(400)
        .json({ error: "Keine erlaubten Felder im patch." });
    }

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("einsatz")
      .update(clean)
      .eq("id", id)
      .select(
        "id, status, dauer_hours, mitarbeiterstunden, crew_size, fahrer, kolonne_id, datum, time_von, time_bis, work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell",
      )
      .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json({ ok: true, item: data });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err?.message ?? String(err) });
  }
}
