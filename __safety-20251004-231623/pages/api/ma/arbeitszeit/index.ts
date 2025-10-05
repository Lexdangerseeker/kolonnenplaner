// src/pages/api/ma/arbeitszeit/index.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";
import { verify, getCookie } from "@/lib/maAuth";

function ymd(d: Date) {
  const z = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function firstOfMonth(d = new Date()) {
  return ymd(new Date(d.getFullYear(), d.getMonth(), 1));
}
function lastOfMonth(d = new Date()) {
  return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}
function parseHM(input: string): string | null {
  if (!input) return null;
  const s = String(input).trim();
  // normalize: 7,30 / 7.30 / 7:30 / 730 / 07:30
  const mComma = s.match(/^(\d{1,2})[,:.](\d{1,2})$/);
  if (mComma) {
    const h = Math.min(23, Math.max(0, parseInt(mComma[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mComma[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const mPlain = s.match(/^(\d{1,2})(\d{2})$/);
  if (mPlain) {
    const h = Math.min(23, Math.max(0, parseInt(mPlain[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mPlain[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const mColon = s.match(/^(\d{1,2}):(\d{2})$/);
  if (mColon) {
    const h = Math.min(23, Math.max(0, parseInt(mColon[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(mColon[2], 10)));
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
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

  if (req.method === "GET") {
    const from = String(req.query.from || firstOfMonth());
    const to = String(req.query.to || lastOfMonth());
    // Einträge holen
    const q = await sb
      .from("arbeitszeit")
      .select("id, datum, start_hm, ende_hm, pause_min, stunden")
      .eq("mitarbeiter_id", userId)
      .gte("datum", from)
      .lte("datum", to)
      .order("datum", { ascending: true });

    if (q.error) return res.status(500).json({ error: q.error.message });
    const rows = q.data || [];

    // Feiertage im Zeitraum
    const fq = await sb
      .from("feiertag")
      .select("datum, title")
      .gte("datum", from)
      .lte("datum", to);
    const feiertage: { datum: string; title: string }[] = (fq.error ? [] : fq.data) || [];

    // Summen
    const sumArbeitszeit = rows.reduce((s, r: any) => s + Number(r.stunden || 0), 0);
    const sumFeiertag = feiertage.reduce((s, f) => {
      const d = new Date(f.datum + "T00:00:00Z");
      const weekday = d.getUTCDay(); // 1=Mon ... 5=Fri
      const isFri = weekday === 5;
      const credit = isFri ? 7 : (weekday >= 1 && weekday <= 4 ? 8 : 0);
      return s + credit;
    }, 0);

    return res.status(200).json({
      ok: true,
      from,
      to,
      rows,
      totals: {
        arbeitszeit_stunden: Math.round(sumArbeitszeit * 100) / 100,
        feiertag_gutschrift_stunden: sumFeiertag,
        gesamt_stunden: Math.round((sumArbeitszeit + sumFeiertag) * 100) / 100,
      },
      feiertage,
    });
  }

  if (req.method === "POST") {
    const { datum, start, ende, pause_min } = req.body || {};
    const date = String(datum || "").slice(0, 10);
    const startHM = parseHM(String(start || ""));
    const endHM = parseHM(String(ende || ""));
    const pause = Number.isFinite(Number(pause_min)) ? Number(pause_min) : 0;

    if (!date || !startHM || !endHM) {
      return res.status(400).json({ error: "datum, start, ende erforderlich (start/ende z.B. 7:30)" });
    }
    const stunden = diffHours(startHM, endHM, pause);

    // Sicherstellen: pro (MA, Datum) nur 1 Eintrag (nicht löschen/duplizieren)
    const exist = await sb
      .from("arbeitszeit")
      .select("id")
      .eq("mitarbeiter_id", userId)
      .eq("datum", date)
      .limit(1)
      .maybeSingle();

    if (exist.data?.id) {
      return res.status(409).json({
        error: "Für dieses Datum existiert bereits ein Eintrag. Bitte per PATCH aktualisieren.",
        id: exist.data.id,
      });
    }

    const ins = await sb
      .from("arbeitszeit")
      .insert({
        mitarbeiter_id: userId,
        datum: date,
        start_hm: startHM,
        ende_hm: endHM,
        pause_min: pause,
        stunden,
      })
      .select()
      .single();

    if (ins.error) return res.status(500).json({ error: ins.error.message });
    return res.status(201).json({ ok: true, row: ins.data });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).end();
}
