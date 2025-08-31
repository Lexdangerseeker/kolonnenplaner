import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";
import { requireSession } from "../../../lib/maSession";

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function addDaysISO(iso: string, days: number) {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  try {
    const kolParam = (req.query.kolonne as string | undefined)?.trim();
    const daysParam = Number(req.query.days ?? 30);
    const days =
      Number.isFinite(daysParam) && daysParam > 0
        ? Math.min(daysParam, 90)
        : 30;

    const sb = getSupabaseAdmin();

    // 1) Session bevorzugt
    let sessionUserName: string | null = null;
    try {
      const s = await requireSession(req);
      sessionUserName = s.ma?.name ?? s.user?.email ?? null;
    } catch {
      // 2) Fallback auf PIN
      const t = (req.query.t as string | undefined)?.trim();
      const PIN = (process.env.MA_PUBLIC_PIN ?? "").trim();
      if (PIN) {
        if (!/^\d{4}$/.test(t ?? ""))
          return res
            .status(401)
            .json({ error: "PIN fehlt/ungültig (?t=1234)." });
        if (t !== PIN) return res.status(401).json({ error: "PIN falsch." });
      }
    }

    if (!kolParam)
      return res.status(400).json({ error: "kolonne (ID oder Name) fehlt." });

    // Kolonne auflösen (UUID- oder Name-Suche)
    let kolonneId: string;
    let kolonneName = "";
    if (/^[0-9a-f-]{36}$/i.test(kolParam)) {
      const k = await sb
        .from("kolonne")
        .select("id,name")
        .eq("id", kolParam)
        .single();
      if (k.error || !k.data)
        return res.status(404).json({ error: "Kolonne nicht gefunden." });
      kolonneId = k.data.id;
      kolonneName = k.data.name ?? String(k.data.id);
    } else {
      const k = await sb
        .from("kolonne")
        .select("id,name")
        .ilike("name", kolParam)
        .limit(1)
        .single();
      if (k.error || !k.data)
        return res.status(404).json({ error: "Kolonne nicht gefunden." });
      kolonneId = k.data.id;
      kolonneName = k.data.name ?? String(k.data.id);
    }

    const start = todayISO();
    const end = addDaysISO(start, days);

    const selectStr = `
      id, datum, time_von, time_bis, status,
      dauer_hours, mitarbeiterstunden,
      work_rs, work_hs, work_ss, work_bp, work_grau, work_l, work_wk, work_muell,
      crew_size,
      baustelle:baustelle_id (name, nummer, projekt_nr, kunden_nr)
    `;

    const { data, error } = await sb
      .from("einsatz")
      .select(selectStr)
      .eq("kolonne_id", kolonneId)
      .gte("datum", start)
      .lte("datum", end)
      .order("datum", { ascending: true })
      .order("time_von", { ascending: true });

    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json({
      ok: true,
      kolonne: { id: kolonneId, name: kolonneName },
      user: sessionUserName,
      range: { start, end },
      items: data ?? [],
    });
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message ?? String(e) });
  }
}
