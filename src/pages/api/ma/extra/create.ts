// src/pages/api/ma/extra/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function isHM(s?: string) { return !!s && /^\d{2}:\d{2}$/.test(s); }
function diffHours(von?: string, bis?: string) {
  if (!isHM(von) || !isHM(bis)) return 0;
  const [vh, vm] = (von as string).split(":").map(Number);
  const [bh, bm] = (bis as string).split(":").map(Number);
  return Math.max(0, (bh * 60 + bm) - (vh * 60 + vm)) / 60;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }

  try {
    const {
      einsatz_id,
      datum,
      time_von,
      time_bis,
      beschreibung,
      schnittgut_m3,
      mitarbeiter_anzahl,
    } = (req.body ?? {}) as {
      einsatz_id?: string;
      datum?: string;           // YYYY-MM-DD
      time_von?: string;        // HH:MM
      time_bis?: string;        // HH:MM
      beschreibung?: string;
      schnittgut_m3?: number | string | null;
      mitarbeiter_anzahl?: number | string | null;
    };

    if (!einsatz_id) return res.status(400).json({ error: "einsatz_id ist Pflicht." });
    if (datum && !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return res.status(400).json({ error: "datum muss YYYY-MM-DD sein." });
    if (time_von && !isHM(time_von)) return res.status(400).json({ error: "time_von muss HH:MM sein." });
    if (time_bis && !isHM(time_bis)) return res.status(400).json({ error: "time_bis muss HH:MM sein." });

    const sb = getSupabaseAdmin();

    const ins = await sb.from("einsatz_extra").insert({
      einsatz_id,
      datum: datum || null,
      time_von: time_von || null,
      time_bis: time_bis || null,
      beschreibung: (beschreibung || "").trim() || null,
      schnittgut_m3: schnittgut_m3 == null || schnittgut_m3 === "" ? null : Number(schnittgut_m3),
      mitarbeiter_anzahl: mitarbeiter_anzahl == null || mitarbeiter_anzahl === "" ? null : Number(mitarbeiter_anzahl),
    }).select("id").single();

    if (ins.error) return res.status(400).json({ error: ins.error.message });

    // Optional: MA-Std aus Zusatzarbeit in Summe rechnen? (lassen wir in der View passieren)

    return res.status(200).json({ ok: true, id: ins.data?.id });
  } catch (e:any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
