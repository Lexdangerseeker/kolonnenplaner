import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { verify as verifyAuth, getCookie as getCookieAuth } from "../../../../lib/maAuth";
import { verifyJWT } from "../../../../lib/maJwt";

function ensureWinterTag(note?: string | null) {
  const has = note && /\[#winter\]|\B#winter\b/i.test(note);
  if (has) return note as string;
  const base = (note || "").trim();
  return (base ? base + " " : "") + "[#winter]";
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).end(); }
  try {
    // Session (neu â†’ alt)
    const tokSess = getCookieAuth(req, "ma_sess") || "";
    const sessAuth = tokSess ? (verifyAuth(tokSess) as { sub?: string }) : null;
    let ma_id = sessAuth?.sub as string | undefined;
    if (!ma_id) {
      const legacy = req.cookies["ma_session"];
      const jwt = legacy ? verifyJWT<{ ma_id: string }>(legacy) : null;
      if (jwt?.ma_id) ma_id = jwt.ma_id;
    }
    if (!ma_id) return res.status(401).json({ error: "Nicht eingeloggt" });

    const {
      datum,
      time_von,
      time_bis,
      pause_min,
      art = "arbeit",
      fahrer = false,
      note = "",
    } = (req.body ?? {}) as Record<string, any>;

    if (!datum) return res.status(400).json({ error: "datum erforderlich" });
    if (art === "arbeit" && (!time_von || !time_bis)) {
      return res.status(400).json({ error: "Zeit von/bis erforderlich" });
    }

    const isWinterHeader =
      String(req.headers["x-ma-winter"] ?? "").trim().toLowerCase() in { "1":1, "true":1, "yes":1, "winter":1 };

    const finalNote = isWinterHeader ? ensureWinterTag(note) : note;
    const pauseClean = art === "arbeit" ? Number(pause_min ?? 30) : Number(pause_min ?? 0);

    const sb = getSupabaseAdmin();
    const ins = await sb
      .from("ma_arbeitszeit")
      .insert({
        ma_id,
        datum,
        time_von: art === "arbeit" ? time_von : null,
        time_bis: art === "arbeit" ? time_bis : null,
        pause_min: pauseClean,
        art,
        fahrer: !!fahrer,
        note: finalNote || null,
      })
      .select("*")
      .single();

    if (ins.error) return res.status(400).json({ error: ins.error.message });

    res.status(200).json({ ok: true, row: ins.data });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
