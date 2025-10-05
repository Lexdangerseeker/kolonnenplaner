// src/pages/api/ma/einsatz/set-last-done.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireSession } from "../../../../lib/maSession";

function isISO(d?: string) {
  return !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

/** Heutiges Datum als YYYY-MM-DD in Europe/Berlin */
function todayBerlinISO(): string {
  const now = new Date();
  const berlin = new Date(
    now.toLocaleString("en-US", { timeZone: "Europe/Berlin" })
  );
  berlin.setHours(0, 0, 0, 0);
  return berlin.toISOString().slice(0, 10);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    // Nur eingeloggte Mitarbeitende dÃ¼rfen das setzen
    await requireSession(req);

    const { baustelle_id, datum } = (req.body || {}) as {
      baustelle_id?: string;
      datum?: string;
    };

    if (!baustelle_id) {
      return res.status(400).json({ error: "baustelle_id erforderlich." });
    }

    const day = isISO(datum) ? datum! : todayBerlinISO();
    const sb = getSupabaseAdmin();

    // 1) Idempotenz: existiert bereits ein 'erledigt'-Eintrag an diesem Tag?
    const check = await sb
      .from("einsatz")
      .select("id")
      .eq("baustelle_id", baustelle_id)
      .eq("datum", day)
      .eq("status", "erledigt")
      .maybeSingle();

    if (check.data?.id) {
      return res.status(200).json({ ok: true, already: true, id: check.data.id, datum: day });
    }

    // 2) Neutralen Eintrag anlegen, der alle Constraints erfÃ¼llt
    const SAFE_FROM = "07:30";
    const SAFE_TO = "07:30"; // gleiche Zeit => 0 h

    const ins = await sb
      .from("einsatz")
      .insert([{
        baustelle_id,
        datum: day,
        status: "erledigt",

        time_von: SAFE_FROM,
        time_bis: SAFE_TO,
        crew_size: 1,               // erfÃ¼llt "crew_size" Checks

        // neutrale Summen/Flags (nur bekannte Spalten!)
        dauer_hours: 0,
        mitarbeiterstunden: 0,
        work_rs: false,
        work_hs: false,
        work_ss: false,
        work_bp: false,
        work_grau: false,
        work_l: false,
        work_wk: false,
        work_muell: false,
      }])
      .select("id")
      .single();

    if (ins.error) {
      return res.status(502).json({ error: ins.error.message });
    }

    return res.status(200).json({ ok: true, id: ins.data.id, datum: day });
  } catch (e: any) {
    console.error("set-last-done error:", e?.message || e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
