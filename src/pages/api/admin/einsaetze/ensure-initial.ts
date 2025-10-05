// src/pages/api/admin/einsaetze/ensure-initial.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

// Hilfsfunktionen
function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** ISO-Tag 1..7 (Mo=1 ... So=7) Ã¢â‚¬â€œ fÃƒÂ¼r wochentag-Constraint */
function isoDow(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  const wd = d.getUTCDay(); // 0..6, So=0
  return wd === 0 ? 7 : wd;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // Middleware schÃƒÂ¼tzt /api/admin/* bereits via Basic Auth.
    const sb = getSupabaseAdmin();

    // Query-Parameter
    const name = (req.query.name as string | undefined)?.trim(); // optional: auf Namen filtern
    const daysBack = Math.max(0, parseInt(String(req.query.daysBack ?? "7"), 10) || 0);
    const daysForward = Math.max(1, parseInt(String(req.query.daysForward ?? "60"), 10) || 60);
    const projectOnly = String(req.query.projectOnly ?? "1") === "1"; // nur Baustellen mit projekt_nr

    const winFrom = addDaysISO(todayISO(), -daysBack);
    const winTo = addDaysISO(todayISO(), daysForward);

    // Baustellen holen
    let q = sb
      .from("baustelle")
      .select("id, name, nummer, aktiv, projekt_nr, start_date, rhythm_days")
      .eq("aktiv", true);

    if (projectOnly) q = q.not("projekt_nr", "is", null);
    if (name) q = q.ilike("name", `%${name}%`);

    const { data: sites, error: sitesErr } = await q.order("name");
    if (sitesErr) throw sitesErr;

    const created: any[] = [];
    const skipped: Array<{ baustelle_id: string; reason: string }> = [];

    for (const s of sites || []) {
      // Gibt es bereits irgendeinen Einsatz im Zeitfenster?
      const { count, error: cErr } = await sb
        .from("einsatz")
        .select("id", { count: "exact", head: true })
        .eq("baustelle_id", s.id)
        .gte("datum", winFrom)
        .lte("datum", winTo);

      if (cErr) {
        skipped.push({ baustelle_id: s.id, reason: `count-error: ${cErr.message}` });
        continue;
      }
      if ((count ?? 0) > 0) {
        skipped.push({ baustelle_id: s.id, reason: "exists-in-window" });
        continue;
      }

      // Wunschtermin bestimmen:
      // 1) start_date falls gesetzt, sonst heute
      let target = (s.start_date as string) || todayISO();
      // Falls start_date auÃƒÅ¸erhalb des Fensters liegt, nach innen ziehen
      if (target < winFrom) target = winFrom;
      if (target > winTo) target = todayISO(); // lieber heute als zu weit in der Zukunft

      // Wochentag berechnen (Constraint absichern)
      const dow = isoDow(target);

      // Einen initialen geplanten Einsatz anlegen
      const payload = {
        baustelle_id: s.id,
        datum: target,
        time_von: "07:00",
        time_bis: "15:30",
        crew_size: 2,
        status: "geplant",
        wochentag: dow,
      };

      const { data: ins, error: insErr } = await sb.from("einsatz").insert(payload).select("id, datum").single();
      if (insErr) {
        skipped.push({ baustelle_id: s.id, reason: `insert-error: ${insErr.message}` });
        continue;
      }
      created.push({ baustelle_id: s.id, einsatz_id: ins?.id, datum: ins?.datum });
    }

    return res.status(200).json({
      ok: true,
      from: winFrom,
      to: winTo,
      projectOnly,
      filteredByName: !!name,
      count: { sites: (sites || []).length, created: created.length, skipped: skipped.length },
      created,
      skipped,
    });
  } catch (e: any) {
    console.error("ensure-initial error:", e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
