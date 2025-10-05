// src/pages/api/ma/einsatz/erledigt.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify, getCookie } from "../../../../lib/maAuth";

function isISO(d?: string | null) {
  return !!d && /^\d{4}-\d{2}-\d{2}$/.test(String(d));
}
function toHM(s?: string | null) {
  if (!s) return null;
  const t = String(s);
  return /^\d{2}:\d{2}$/.test(t) ? t : null;
}
function diffHM(von?: string | null, bis?: string | null) {
  const a = toHM(von);
  const b = toHM(bis);
  if (!a || !b) return 0;
  const [vh, vm] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  const mins = bh * 60 + bm - (vh * 60 + vm);
  return Math.max(0, mins) / 60;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }

    // 1) Mitarbeiter-Session prÃ¼fen
    const sess = verify(getCookie(req, "ma_sess") || undefined);
    if (!sess?.sub) {
      return res.status(401).json({ error: "Nicht eingeloggt." });
    }

    // 2) Input lesen & validieren
    const {
      baustelle_id,
      datum,
      time_von,
      time_bis,
      pause_min,
      crew_size,
      // Flags
      work_rs,
      work_hs,
      work_ss,
      work_bp,
      work_grau,
      work_l,
      work_wk,
      work_muell,
      // Mengen
      schnittgut_m3,
      // Rhythmus/Planung
      rhythmus_tage,
      next_manual,
    } = (req.body || {}) as Record<string, any>;

    if (!baustelle_id || !isISO(datum)) {
      return res.status(400).json({ error: "baustelle_id und datum (YYYY-MM-DD) erforderlich." });
    }

    const tv = toHM(time_von) || "07:30";
    const tb = toHM(time_bis) || "16:00";
    const pause = Number.isFinite(Number(pause_min)) ? Math.max(0, Number(pause_min)) : 0;
    const crew = Number.isFinite(Number(crew_size)) ? Math.max(1, Number(crew_size)) : 1;

    const sb = getSupabaseAdmin();

    // Hilfsfunktion: nÃ¤chsten Termin errechnen
    const computeNextISO = (): string | null => {
      if (isISO(next_manual)) return next_manual;
      const r = Number(rhythmus_tage);
      if (Number.isFinite(r) && r > 0) {
        const d = new Date(datum + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() + r);
        return d.toISOString().slice(0, 10);
      }
      return null;
    };

    // 3) PrÃ¼fen, ob erledigt fÃ¼r (baustelle_id, datum) bereits existiert
    const exist = await sb
      .from("einsatz")
      .select("id", { count: "exact" })
      .eq("baustelle_id", baustelle_id)
      .eq("datum", datum)
      .eq("status", "erledigt")
      .limit(1);

    let erledigtId: string | null = null;

    if (exist.error) {
      return res.status(502).json({ error: exist.error.message, stage: "check_exists" });
    }

    if ((exist.count || 0) > 0) {
      // â–º Idempotentes Verhalten: vorhandene ID nehmen
      erledigtId = exist.data?.[0]?.id ?? null;

      // trotzdem: nÃ¤chsten geplanten Termin (falls nicht vorhanden) anlegen
      const nextISO = computeNextISO();
      if (nextISO) {
        const planExists = await sb
          .from("einsatz")
          .select("id", { count: "exact", head: true })
          .eq("baustelle_id", baustelle_id)
          .eq("datum", nextISO)
          .eq("status", "geplant");

        if (!planExists.error && (planExists.count || 0) === 0) {
          await sb.from("einsatz").insert([
            {
              baustelle_id,
              datum: nextISO,
              status: "geplant",
              time_von: "07:30",
              time_bis: "16:00",
              pause_min: 0,
              crew_size: 1,
            },
          ]);
        }
      }

      return res.status(200).json({
        ok: true,
        id: erledigtId,
        reason: "already-existed",
      });
    }

    // 4) Neu anlegen (erledigt)
    const dauerRaw = diffHM(tv, tb);
    const dauer = Math.max(0, dauerRaw - pause / 60);
    const maStd = Math.max(0, dauer * crew);

    const ins = await sb
      .from("einsatz")
      .insert([
        {
          baustelle_id,
          datum,
          status: "erledigt",
          time_von: tv,
          time_bis: tb,
          pause_min: pause,
          crew_size: crew,
          dauer_hours: dauer,
          mitarbeiterstunden: maStd,
          work_rs: !!work_rs,
          work_hs: !!work_hs,
          work_ss: !!work_ss,
          work_bp: !!work_bp,
          work_grau: !!work_grau,
          work_l: !!work_l,
          work_wk: !!work_wk,
          work_muell: !!work_muell,
          schnittgut_sum_m3: Number.isFinite(Number(schnittgut_m3)) ? Number(schnittgut_m3) : 0,
        },
      ])
      .select("id")
      .single();

    if (ins.error) {
      return res.status(502).json({ error: ins.error.message, stage: "insert_erledigt" });
    }

    erledigtId = ins.data?.id ?? null;

    // 5) Optional nÃ¤chsten geplanten Termin
    const nextISO = computeNextISO();
    if (nextISO) {
      const planExists = await sb
        .from("einsatz")
        .select("id", { count: "exact", head: true })
        .eq("baustelle_id", baustelle_id)
        .eq("datum", nextISO)
        .eq("status", "geplant");

      if (!planExists.error && (planExists.count || 0) === 0) {
        await sb.from("einsatz").insert([
          {
            baustelle_id,
            datum: nextISO,
            status: "geplant",
            time_von: "07:30",
            time_bis: "16:00",
            pause_min: 0,
            crew_size: 1,
          },
        ]);
      }
    }

    return res.status(200).json({ ok: true, id: erledigtId });
  } catch (e: any) {
    console.error("erledigt api error:", e?.message || e);
    return res.status(500).json({ error: e?.message || String(e) || "Unbekannter Fehler" });
  }
}
