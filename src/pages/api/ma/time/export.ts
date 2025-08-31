import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verifyJWT } from "../../../../lib/maJwt";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  try {
    const token = req.cookies["ma_session"];
    const sess = token ? verifyJWT<{ ma_id: string; name?: string; vorname?: string; nachname?: string }>(token) : null;
    if (!sess?.ma_id) return res.status(401).json({ error: "Nicht eingeloggt" });

    const from = (req.query.from as string) || "";
    const to = (req.query.to as string) || "";
    const sb = getSupabaseAdmin();

    let q = sb.from("ma_arbeitszeit").select("*").eq("ma_id", sess.ma_id).order("datum");
    if (from) q = q.gte("datum", from);
    if (to) q = q.lte("datum", to);

    const { data, error } = await q;
    if (error) return res.status(400).json({ error: error.message });

    const rows = (data || []) as any[];
    const header = ["Datum","Art","Von","Bis","Pause (Min)","Fahrer","Stunden","Notiz"];
    const csv = [
      "\ufeff" + header.join(";"),
      ...rows.map(r => [
        r.datum,
        r.art,
        r.time_von ?? "",
        r.time_bis ?? "",
        r.pause_min ?? 0,
        r.fahrer ? "ja" : "nein",
        Number(r.hours || 0).toFixed(2),
        (r.note || "").replace(/[\r\n;]+/g," ").trim(),
      ].join(";"))
    ].join("\r\n");

    const filename = `Arbeitszeit_${(sess.vorname || "")}_${(sess.nachname || sess.name || "MA")}_${from || "von"}_${to || "bis"}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
