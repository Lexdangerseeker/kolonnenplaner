import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

function okBasic(req: NextApiRequest) {
  const auth = req.headers.authorization || "";
  const m = auth.match(/^Basic\s+(.+)$/i);
  if (!m) return false;
  try {
    const dec = Buffer.from(m[1], "base64").toString("ascii");
    const [u, p] = dec.split(":");
    return u === (process.env.BASIC_AUTH_USER || "") && p === (process.env.BASIC_AUTH_PASS || "");
  } catch { return false; }
}
function todayISO() {
  const d = new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10);
}
function addDaysISO(iso:string, days:number) {
  const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}
function isoWeekday(iso:string) {
  const d = new Date(iso+"T00:00:00Z");
  const w = d.getUTCDay(); // 0..6 (So=0)
  return w === 0 ? 7 : w;  // 1..7 (Mo=1)
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!okBasic(req)) {
    res.setHeader("WWW-Authenticate", 'Basic realm="Kolonnenplan Admin"');
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const sb = getSupabaseAdmin();

  const qName = (req.query.name as string | undefined)?.trim();
  const qSite = (req.query.site as string | undefined)?.trim();
  const daysForward = Math.max(1, parseInt(String(req.query.daysForward ?? "60"), 10));
  const forceOne = String(req.query.forceOne ?? "") === "1";

  // 1) Baustellen auswÃƒÂ¤hlen
  let bq = sb.from("baustelle")
    .select("id, name, nummer, aktiv, start_date, rhythm_days")
    .eq("aktiv", true);

  if (qSite) bq = bq.eq("id", qSite);
  if (qName) bq = bq.ilike("name", `%${qName}%`);

  const bres = await bq;
  if (bres.error) return res.status(500).json({ error: bres.error.message });
  const sites = (bres.data || []) as any[];
  if (!sites.length) return res.json({ ok:true, daysForward, created:[], skipped:[], count:{ created:0, skipped:0 } });

  const created:any[] = [];
  const skipped:any[] = [];
  const T0 = todayISO();
  const TMAX = addDaysISO(T0, daysForward);

  for (const s of sites) {
    // letzter erledigter
    const lastDoneQ = await sb.from("einsatz")
      .select("datum, status")
      .eq("baustelle_id", s.id)
      .eq("status","erledigt")
      .order("datum", { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastDone = lastDoneQ.data?.datum || s.start_date || T0;

    // existiert schon ein offener/geplanter kÃƒÂ¼nftiger?
    const openQ = await sb.from("einsatz")
      .select("id, datum, status, time_von, time_bis")
      .eq("baustelle_id", s.id)
      .neq("status","erledigt")
      .gte("datum", T0)
      .order("datum",{ ascending:true })
      .limit(1);
    if (openQ.error) return res.status(500).json({ error: openQ.error.message });

    // Ziel-Datum bestimmen
    let nextDue: string | null = null;
    if (s.rhythm_days && s.rhythm_days > 0) {
      nextDue = addDaysISO(lastDone, s.rhythm_days);
    }

    if (!nextDue) {
      // kein Rhythmus: wenn nichts Offenes existiert und forceOne, setze heute
      if (!openQ.data?.length && forceOne) {
        nextDue = T0;
      } else {
        skipped.push({ site:s.id, reason:"no_rhythm_and_open_exists" });
        continue;
      }
    }

    // begrenzen ins Fenster
    if (nextDue > TMAX && !forceOne) {
      skipped.push({ site:s.id, due: nextDue, reason:"after_window" });
      continue;
    }

    // wenn schon offener existiert und nicht forceOne -> skip
    if (openQ.data?.length && !forceOne) {
      skipped.push({ site:s.id, reason:"open_exists", open: openQ.data[0] });
      continue;
    }

    // Insert (Datum nicht vor heute, damit Planung praktikabel bleibt)
    const planDate = nextDue < T0 ? T0 : nextDue;
    const payload:any = {
      baustelle_id: s.id,
      datum: planDate,
      time_von: "07:00",
      time_bis: "15:30",
      crew_size: 2,
      status: "geplant",
    };

    // wochentag (wegen Constraint)
    (payload as any).wochentag = isoWeekday(planDate);

    const ins = await sb.from("einsatz").insert(payload).select("id, datum").single();
    if (ins.error) {
      skipped.push({ site:s.id, reason:"insert_error", error: ins.error.message });
      continue;
    }
    created.push({ site:s.id, einsatz: ins.data });
  }

  return res.json({
    ok:true,
    daysForward,
    created,
    skipped,
    count:{ created: created.length, skipped: skipped.length }
  });
}
