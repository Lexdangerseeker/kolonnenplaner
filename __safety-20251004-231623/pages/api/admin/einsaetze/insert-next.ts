// src/pages/api/admin/einsaetze/insert-next.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function isHM(s?: string | null) {
  return !!s && /^\d{2}:\d{2}$/.test(s);
}
function hours(von?: string | null, bis?: string | null) {
  if (!isHM(von) || !isHM(bis)) return 0;
  const [vh, vm] = (von as string).split(":").map(Number);
  const [bh, bm] = (bis as string).split(":").map(Number);
  return Math.max(0, (bh * 60 + bm) - (vh * 60 + vm)) / 60;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const { baustelle_id, datum, time_von, time_bis, crew_size, kolonne_id } =
      (req.body ?? {}) as {
        baustelle_id?: string;
        datum?: string;
        time_von?: string | null;
        time_bis?: string | null;
        crew_size?: number | string | null;
        kolonne_id?: string | null;
      };

    if (!baustelle_id || !datum) {
      return res.status(400).json({ error: "baustelle_id und datum sind Pflicht." });
    }
    if (time_von && !isHM(time_von)) {
      return res.status(400).json({ error: "time_von muss HH:MM sein." });
    }
    if (time_bis && !isHM(time_bis)) {
      return res.status(400).json({ error: "time_bis muss HH:MM sein." });
    }

    const crew = Math.max(1, Math.min(50, Number(crew_size ?? 2)));
    const dur = hours(time_von || null, time_bis || null);
    const dauer_hours = Number(dur.toFixed(2));
    const mitarbeiterstunden = Number((dur * crew).toFixed(2));

    const sb = getSupabaseAdmin();

    // Duplikate verhindern: Konflikt auf (baustelle_id, datum, time_von)
    const up = await sb
      .from("einsatz")
      .upsert(
        [
          {
            baustelle_id,
            kolonne_id: kolonne_id || null,
            datum,
            time_von: time_von || null,
            time_bis: time_bis || null,
            crew_size: crew,
            dauer_hours,
            mitarbeiterstunden,
            status: "geplant",
          },
        ],
        {
          onConflict: "baustelle_id,datum,time_von",
          ignoreDuplicates: true,
        },
      )
      .select("id")
      .single();

    if (up.error) {
      return res.status(400).json({ error: up.error.message });
    }

    return res.status(200).json({ ok: true, id: up.data?.id ?? null });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
