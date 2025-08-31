import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verifyJWT } from "../../../../lib/maJwt";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).end(); }
  try {
    const token = req.cookies["ma_session"];
    const sess = token ? verifyJWT<{ ma_id: string }>(token) : null;
    if (!sess?.ma_id) return res.status(401).json({ error: "Nicht eingeloggt" });

    const from = (req.query.from as string) || "";
    const to = (req.query.to as string) || "";
    const sb = getSupabaseAdmin();

    let q = sb.from("ma_arbeitszeit").select("*").eq("ma_id", sess.ma_id).order("datum", { ascending: false }).order("created_at", { ascending: false });
    if (from) q = q.gte("datum", from);
    if (to) q = q.lte("datum", to);

    const { data, error } = await q;
    if (error) return res.status(400).json({ error: error.message });

    const totals = (data || []).reduce((acc: any, r: any) => {
      acc.hours = (acc.hours || 0) + Number(r.hours || 0);
      acc.days_urlaub = acc.days_urlaub || 0;
      acc.days_krank = acc.days_krank || 0;
      if (r.art === "urlaub") acc.days_urlaub += 1;
      if (r.art === "krank") acc.days_krank += 1;
      return acc;
    }, {});

    res.status(200).json({ items: data || [], totals });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
