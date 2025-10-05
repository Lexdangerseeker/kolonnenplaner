// src/pages/api/ma/arbeitszeit/[id].ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verify, getCookie } from "@/lib/maAuth";

function parseHM(input?: string | null): string | null {
  if (!input) return null;
  const s = String(input).trim();
  const m1 = s.match(/^(\d{1,2})[,:.](\d{1,2})$/);
  if (m1) return `${String(+m1[1]).padStart(2, "0")}:${String(+m1[2]).padStart(2, "0")}`;
  const m2 = s.match(/^(\d{1,2})(\d{2})$/);
  if (m2) return `${String(+m2[1]).padStart(2, "0")}:${String(+m2[2]).padStart(2, "0")}`;
  const m3 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m3) return `${String(+m3[1]).padStart(2, "0")}:${String(+m3[2]).padStart(2, "0")}`;
  return null;
}
function diffHours(startHM: string, endHM: string, pauseMin: number) {
  const [sh, sm] = startHM.split(":").map((n) => parseInt(n, 10));
  const [eh, em] = endHM.split(":").map((n) => parseInt(n, 10));
  let mins = eh * 60 + em - (sh * 60 + sm);
  mins = Math.max(0, mins - Math.max(0, Math.floor(pauseMin || 0)));
  return Math.max(0, Math.round((mins / 60) * 100) / 100);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sb = getSupabaseAdmin();
  const sess = verify(getCookie(req, "ma_sess") || undefined);
  if (!sess?.sub) return res.status(401).json({ error: "Nicht eingeloggt" });
  const userId: string = sess.sub;

  const id = String(req.query.id || "");
  if (!id) return res.status(400).json({ error: "id fehlt" });

  // Ownership prüfen
  const owner = await sb
    .from("arbeitszeit")
    .select("id, mitarbeiter_id")
    .eq("id", id)
    .single();

  if (owner.error || !owner.data) return res.status(404).json({ error: "nicht gefunden" });
  if (owner.data.mitarbeiter_id !== userId) return res.status(403).json({ error: "forbidden" });

  if (req.method === "GET") {
    const q = await sb
      .from("arbeitszeit")
      .select("id, datum, start_hm, ende_hm, pause_min, stunden")
      .eq("id", id)
      .single();
    if (q.error) return res.status(500).json({ error: q.error.message });
    return res.status(200).json({ ok: true, row: q.data });
  }

  if (req.method === "PATCH") {
    const { datum, start, ende, pause_min } = req.body || {};

    const patch: any = {};
    if (datum) patch.datum = String(datum).slice(0, 10);
    const startHM = start != null ? parseHM(String(start)) : null;
    const endHM = ende != null ? parseHM(String(ende)) : null;
    if (start != null) patch.start_hm = startHM;
    if (ende != null) patch.ende_hm = endHM;
    if (pause_min != null) patch.pause_min = Number(pause_min);

    // aktuelle Werte holen, um Stunden korrekt zu rechnen
    const curQ = await sb
      .from("arbeitszeit")
      .select("start_hm, ende_hm, pause_min")
      .eq("id", id)
      .single();
    if (curQ.error) return res.status(500).json({ error: curQ.error.message });

    const sHM = startHM ?? curQ.data.start_hm;
    const eHM = endHM ?? curQ.data.ende_hm;
    const pMin =
      patch.pause_min != null ? Number(patch.pause_min) : Number(curQ.data.pause_min || 0);

    if (sHM && eHM) {
      patch.stunden = diffHours(sHM, eHM, pMin);
    }

    const up = await sb.from("arbeitszeit").update(patch).eq("id", id).select().single();
    if (up.error) return res.status(500).json({ error: up.error.message });
    return res.status(200).json({ ok: true, row: up.data });
  }

  res.setHeader("Allow", "GET, PATCH");
  return res.status(405).end();
}
