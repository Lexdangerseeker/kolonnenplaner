// src/pages/api/ma/einsatz/complete.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

function toHM(s?: string|null){ if(!s) return null; const m=String(s).match(/^\d{2}:\d{2}/); return m? m[0]: null; }
function diffHM(a?:string|null,b?:string|null){ const A=toHM(a),B=toHM(b); if(!A||!B) return 0;
  const [h1,m1]=A.split(":").map(Number), [h2,m2]=B.split(":").map(Number);
  return Math.max(0,(h2*60+m2)-(h1*60+m1))/60;
}
function addDaysISO(iso:string,days:number){ const d=new Date(iso+"T00:00:00Z"); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });

  const {
    baustelle_id,
    datum,
    time_von,
    time_bis,
    pause_min = 0,
    crew_size = 1,
    flags = {},
    m3 = 0,
    next_override = null,
    rhythmus_tage = 21,
  } = req.body || {};

  // Mindestvalidierung
  if (!baustelle_id || !datum || !time_von || !time_bis)
    return res.status(400).json({ error: "baustelle_id, datum, time_von, time_bis erforderlich." });

  const sb = getSupabaseAdmin();

  // 1) Doppel-Eintrag am selben Tag verhindern
  const dup = await sb
    .from("einsatz")
    .select("id")
    .eq("baustelle_id", baustelle_id)
    .eq("status", "erledigt")
    .eq("datum", datum)
    .limit(1)
    .maybeSingle();

  if (dup.error) {
    // bei maybeSingle kommt error, wenn none â€“ ignorieren
    if (dup.error.code && dup.error.code !== "PGRST116") {
      return res.status(500).json({ error: dup.error.message, stage: "check-dup" });
    }
  } else if (dup.data) {
    return res.status(207).json({
      warn: "FÃ¼r diese Baustelle existiert heute bereits ein erledigter Eintrag. Es wird nichts doppelt gezÃ¤hlt.",
    });
  }

  // 2) Stunden berechnen (Pause wird nur in die Stunden eingerechnet, nicht separat gespeichert)
  const dauer = Math.max(0, diffHM(time_von, time_bis) - (Number(pause_min)||0)/60);
  const crew = Math.max(1, Number(crew_size)||1);
  const maStd = dauer * crew;

  // 3) erledigt-Einsatz anlegen
  const insert = await sb.from("einsatz").insert({
    baustelle_id,
    datum,
    status: "erledigt",
    time_von,
    time_bis,
    crew_size: crew,
    dauer_hours: Math.round(dauer*100)/100,
    mitarbeiterstunden: Math.round(maStd*100)/100,
    schnittgut_sum_m3: Number(m3)||0,
    work_rs: !!flags.rs,
    work_hs: !!flags.hs,
    work_ss: !!flags.ss,
    work_bp: !!flags.bp,
    work_grau: !!flags.grau,
    work_l: !!flags.l,
    work_wk: !!flags.wk,
    work_muell: !!flags.m,
  }).select("id").single();

  if (insert.error) {
    return res.status(500).json({ error: insert.error.message, stage: "insert-done" });
  }

  // 4) Auto-Plan: nÃ¤chster geplanter Termin
  const nextDate = next_override || addDaysISO(datum, Number(rhythmus_tage)||21);

  // Manche DBs haben NOT NULL auf time_von/time_bis â€“ setze neutrale Defaultzeiten
  const plan = await sb.from("einsatz").insert({
    baustelle_id,
    datum: nextDate,
    status: "geplant",
    time_von: "07:30",
    time_bis: "16:00",
    crew_size: 1,
  });

  // Wenn das Planen scheitert, trotzdem 200 mit Hinweis (nichts lÃ¶schen)
  if (plan.error) {
    return res.status(200).json({
      ok: true,
      message: "Erledigt gespeichert. NÃ¤chster Termin konnte nicht geplant werden (siehe Hinweis).",
      hint: plan.error.message,
    });
  }

  return res.status(200).json({ ok: true, message: "Erledigt + nÃ¤chster Termin geplant." });
}
