import type { NextApiRequest, NextApiResponse } from "next";
import { createClient } from "@supabase/supabase-js";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
): Promise<void> {
  try {
    const sb = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE!,
      { auth: { persistSession: false } },
    );

    const { data: kolA, error: kolErr } = await sb
      .from("kolonne")
      .upsert({ name: "A" }, { onConflict: "name" })
      .select("id")
      .single();
    if (kolErr) {
      res.status(400).json({ error: kolErr.message });
      return;
    }
    const kolonne_id = kolA!.id;

    const { data: b, error: bErr } = await sb
      .from("baustelle")
      .insert({
        name: "Testbaustelle",
        adresse: "Musterstraße 1",
        plz: "45475",
        ort: "Mülheim an der Ruhr",
        rhythm_days: 14,
        start_date: new Date().toISOString().slice(0, 10),
      })
      .select("id, nummer")
      .single();
    if (bErr) {
      res.status(400).json({ error: bErr.message });
      return;
    }
    const baustelle_id = b!.id;

    const todayISO = new Date().toISOString().slice(0, 10);
    const { data: e, error: eErr } = await sb
      .from("einsatz")
      .insert({
        baustelle_id,
        kolonne_id,
        datum: todayISO,
        time_von: "07:00",
        time_bis: "15:30",
        crew_size: 2,
        status: "geplant",
      })
      .select("id")
      .single();
    if (eErr) {
      res.status(400).json({ error: eErr.message });
      return;
    }

    res
      .status(200)
      .json({ ok: true, baustelle_id, kolonne_id, einsatz_id: e!.id });
  } catch (e: any) {
    res.status(500).json({ error: String(e) });
  }
}
