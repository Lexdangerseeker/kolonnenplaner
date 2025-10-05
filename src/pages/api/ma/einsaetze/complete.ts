// src/pages/api/ma/einsaetze/complete.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

function toHM(s?: string | null){ if(!s) return null; const t=String(s); return /^\d{2}:\d{2}/.test(t)?t.slice(0,5):null; }
function diffHours(a?: string|null,b?: string|null){ const A=toHM(a),B=toHM(b); if(!A||!B) return 0; const [ah,am]=A.split(":").map(Number),[bh,bm]=B.split(":").map(Number); return Math.max(0,(bh*60+bm)-(ah*60+am))/60; }
function addDaysISO(iso: string, days: number){ const d=new Date(iso+"T00:00:00Z"); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "not logged in" });

  if (req.method !== "POST") return res.status(405).end();
  const {
    baustelle_id,
    date,                  // YYYY-MM-DD
    time_von,
    time_bis,
    pause_min = 0,
    schnittgut_sum_m3,
    crew_size,
    rhythmus_tage = 14,
    autoPlanNext = true
  } = req.body || {};

  if (!baustelle_id || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    return res.status(400).json({ error: "baustelle_id & date(YYYY-MM-DD) erforderlich" });
  }

  const sb = getSupabaseAdmin();

  // 1) Gibt es bereits einen erledigten an diesem Tag?
  const done = await sb.from("einsatz")
    .select("id").eq("baustelle_id", baustelle_id).eq("datum", date).eq("status", "erledigt").limit(1);

  if (done.error) return res.status(502).json({ error: done.error.message });
  if ((done.data || []).length) {
    return res.status(409).json({ error: "already_done", einsatz_id: done.data[0].id });
  }

  // 2) Gibt es einen geplanten Eintrag an diesem Tag? -> umwandeln
  const planned = await sb.from("einsatz")
    .select("id, crew_size")
    .eq("baustelle_id", baustelle_id).eq("datum", date).eq("status", "geplant").limit(1);

  const effH = Math.max(0, diffHours(time_von, time_bis) - Number(pause_min||0)/60);
  let updatedId: string | null = null;

  if (!planned.error && (planned.data || []).length) {
    const id = planned.data![0].id as string;
    const upd = await sb.from("einsatz").update({
      status: "erledigt",
      time_von: toHM(time_von),
      time_bis: toHM(time_bis),
      pause_min: Number(pause_min||0),
      dauer_hours: Math.round(effH*100)/100,
      mitarbeiterstunden: crew_size ? Math.max(0, Math.round(effH * Number(crew_size) * 100)/100) : null,
      schnittgut_sum_m3: (schnittgut_sum_m3 != null ? Number(schnittgut_sum_m3) : null),
      rhythmus_tage: Number(rhythmus_tage||14)
    }).eq("id", id).select("id").single();
    if (upd.error) return res.status(502).json({ error: upd.error.message });
    updatedId = upd.data!.id;
  } else {
    // 3) neuen erledigten anlegen
    const ins = await sb.from("einsatz").insert({
      baustelle_id,
      datum: date,
      status: "erledigt",
      time_von: toHM(time_von),
      time_bis: toHM(time_bis),
      pause_min: Number(pause_min||0),
      dauer_hours: Math.round(effH*100)/100,
      mitarbeiterstunden: crew_size ? Math.max(0, Math.round(effH * Number(crew_size) * 100)/100) : null,
      schnittgut_sum_m3: (schnittgut_sum_m3 != null ? Number(schnittgut_sum_m3) : null),
      rhythmus_tage: Number(rhythmus_tage||14)
    }).select("id").single();
    if (ins.error) return res.status(502).json({ error: ins.error.message });
    updatedId = ins.data!.id;
  }

  // 4) Optional: nÃ¤chsten geplanten Durchgang erzeugen
  if (autoPlanNext) {
    const nextDate = addDaysISO(String(date), Number(rhythmus_tage || 14));
    await sb.from("einsatz").insert({
      baustelle_id,
      datum: nextDate,
      status: "geplant",
      rhythmus_tage: Number(rhythmus_tage||14)
    });
    // Fehler hier nicht fatal
  }

  res.status(200).json({ ok: true, einsatz_id: updatedId });
}
