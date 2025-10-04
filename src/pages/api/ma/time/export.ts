import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify as verifyAuth, getCookie as getCookieAuth } from "../../../../lib/maAuth";
import { verifyJWT } from "../../../../lib/maJwt";

const MIN_PER_Q = 15;
const WINTER_LIMIT_MIN = 7*60 + 30;

function hmToMin(hm: string | null): number | null {
  if (hm == null) return null;
  const s = String(hm).trim().replace(".", ":"); // "HH:MM" oder "HH:MM:SS"
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (Number.isNaN(h) || Number.isNaN(mi)) return null;
  return h * 60 + mi;
}
function roundQuarter(mins: number) {
  return Math.max(0, Math.round(mins / MIN_PER_Q) * MIN_PER_Q);
}
function hasWinterTag(note?: string | null) {
  if (!note) return false;
  return /\[#winter\]|\B#winter\b/i.test(note);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  try {
    // Session (neu → alt)
    const tokSess = getCookieAuth(req, "ma_sess") || "";
    const sessAuth = tokSess ? (verifyAuth(tokSess) as { sub?: string; vorname?: string; nachname?: string }) : null;
    let ma_id = sessAuth?.sub as string | undefined;
    let vorname = (sessAuth as any)?.vorname || "";
    let nachname = (sessAuth as any)?.nachname || "";

    if (!ma_id) {
      const legacy = req.cookies["ma_session"];
      const jwt = legacy ? verifyJWT<{ ma_id: string; vorname?: string; nachname?: string }>(legacy) : null;
      if (jwt?.ma_id) { ma_id = jwt.ma_id; vorname = jwt.vorname || ""; nachname = jwt.nachname || ""; }
    }
    if (!ma_id) return res.status(401).json({ error: "Nicht eingeloggt" });

    const from = (req.query.from as string) || "";
    const to   = (req.query.to   as string) || "";

    const sb = getSupabaseAdmin();
    let q = sb.from("ma_arbeitszeit").select("*").eq("ma_id", ma_id).order("datum");
    if (from) q = q.gte("datum", from);
    if (to)   q = q.lte("datum", to);

    const { data, error } = await q;
    if (error) return res.status(400).json({ error: error.message });

    const rows = (data || []).map((r: any) => {
      const isWork = r.art === "arbeit";
      const start  = hmToMin(r.time_von);
      const end    = hmToMin(r.time_bis);
      const pause  = Number(r.pause_min ?? 0);

      let net = 0;
      if (isWork && start != null && end != null) {
        const raw = Math.max(0, end - start);
        net = Math.max(0, raw - pause);
      }
      const netRounded = roundQuarter(net);

      let weighted = net;
      if (isWork && start != null && end != null && hasWinterTag(r.note)) {
        const early = Math.max(0, Math.min(end, WINTER_LIMIT_MIN) - Math.min(start, WINTER_LIMIT_MIN));
        weighted = net + Math.max(0, early);
      }
      const weightedRounded = roundQuarter(weighted);

      return {
        ...r,
        hours_q:  +(netRounded / 60).toFixed(2),
        hours_w_q:+(weightedRounded / 60).toFixed(2),
      };
    });

    const header = ["Datum","Art","Von","Bis","Pause (Min)","Fahrer","Stunden","Stunden (gerundet)","Stunden (Winter)","Notiz"];
    const csv = [
      "\ufeff" + header.join(";"),
      ...rows.map(r => [
        r.datum,
        r.art,
        r.time_von ?? "",
        r.time_bis ?? "",
        r.pause_min ?? 0,
        r.fahrer ? "ja" : "nein",
        (Number(r.hours || 0)).toFixed(2),
        (Number(r.hours_q || 0)).toFixed(2),
        (Number(r.hours_w_q || r.hours_q || 0)).toFixed(2),
        (r.note || "").replace(/[\r\n;]+/g," ").trim(),
      ].join(";"))
    ].join("\r\n");

    const filename = `Arbeitszeit_${vorname || ""}_${nachname || "MA"}_${from || "von"}_${to || "bis"}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
