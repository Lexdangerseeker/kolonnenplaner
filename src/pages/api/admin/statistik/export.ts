// src/pages/api/admin/statistik/export.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";
import * as XLSX from "xlsx";

function toHM(s?: string | null){ if(!s) return null; const t=String(s); return /^\d{2}:\d{2}/.test(t)?t.slice(0,5):null; }
function diffHM(von?: string | null, bis?: string | null) {
  if (!von || !bis) return 0;
  const [vh, vm] = von.split(":").map((n) => parseInt(n, 10));
  const [bh, bm] = bis.split(":").map((n) => parseInt(n, 10));
  if ([vh, vm, bh, bm].some((x) => !Number.isFinite(x))) return 0;
  const mins = bh * 60 + bm - (vh * 60 + vm);
  return Math.max(0, mins) / 60;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res)) return;
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).end(); }

    const from = String(req.query.from || "").slice(0,10);
    const to = String(req.query.to || "").slice(0,10);
    if (!from || !to) return res.status(400).json({ error: "from/to (YYYY-MM-DD) erforderlich." });

    const sb = getSupabaseAdmin();

    const eq = await sb
      .from("einsatz")
      .select(`
        id, baustelle_id, datum, status, time_von, time_bis, pause_min, crew_size, dauer_hours, mitarbeiterstunden,
        baustelle:baustelle_id ( nummer, name )
      `)
      .eq("status", "erledigt").gte("datum", from).lte("datum", to);
    if (eq.error) return res.status(502).json({ error: eq.error.message, stage: "load_einsatz" });
    const rows = (eq.data || []) as any[];

    const xq = await sb
      .from("einsatz_extra")
      .select("id, baustelle_id, datum, qty_m3, title, note, time_von, time_bis")
      .gte("datum", from).lte("datum", to);
    const extras = (xq.error ? [] : (xq.data || [])) as any[];

    type Agg = { baustelle_id: string; nummer?: string|null; name: string; einsaetze: number; dauer_hours: number; mitarbeiterstunden: number; entsorgung_m3: number; extras_count: number; };
    const map = new Map<string, Agg>();

    for (const r of rows) {
      const id = r.baustelle_id as string;
      const cur = map.get(id) || { baustelle_id: id, nummer: r.baustelle?.[0]?.nummer ?? r.baustelle?.nummer ?? null, name: r.baustelle?.[0]?.name ?? r.baustelle?.name ?? "Ã¢â‚¬â€", einsaetze: 0, dauer_hours: 0, mitarbeiterstunden: 0, entsorgung_m3: 0, extras_count: 0 };
      cur.einsaetze += 1;
      const base = (Number.isFinite(r.dauer_hours) && r.dauer_hours != null ? Number(r.dauer_hours) : diffHM(r.time_von, r.time_bis));
      const eff = Math.max(0, base - Number(r.pause_min || 0)/60);
      const crew = Number(r.crew_size || 1);
      const maStd = (Number.isFinite(r.mitarbeiterstunden) && r.mitarbeiterstunden != null) ? Number(r.mitarbeiterstunden) : Math.max(0, eff * crew);
      cur.dauer_hours += eff;
      cur.mitarbeiterstunden += maStd;
      map.set(id, cur);
    }
    for (const ex of extras) {
      const id = ex.baustelle_id as string; if (!id) continue;
      const cur = map.get(id) || { baustelle_id: id, nummer: null, name: "Ã¢â‚¬â€", einsaetze: 0, dauer_hours: 0, mitarbeiterstunden: 0, entsorgung_m3: 0, extras_count: 0 };
      const m3 = Number(ex.qty_m3 || 0); if (Number.isFinite(m3)) cur.entsorgung_m3 += m3;
      cur.extras_count += 1;
      map.set(id, cur);
    }

    const overview = [...map.values()].sort((a,b)=>(b.mitarbeiterstunden||0)-(a.mitarbeiterstunden||0) || (b.dauer_hours||0)-(a.dauer_hours||0) || String(a.name).localeCompare(String(b.name)));

    const wb = XLSX.utils.book_new();
    const aoaOverview = [
      ["Von", from, "Bis", to], [],
      ["Nr.", "Baustelle", "EinsÃƒÂ¤tze", "Stunden (eff.)", "MA-Std (eff.)", "Entsorgung (mÃ‚Â³)", "Extras"],
      ...overview.map((r)=>[ r.nummer ?? "", r.name, r.einsaetze, Math.round(r.dauer_hours*100)/100, Math.round(r.mitarbeiterstunden*100)/100, Math.round(r.entsorgung_m3*100)/100, r.extras_count ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoaOverview), "ÃƒÅ“bersicht");

    const detailEinsaetze = rows.map((r)=> {
      const base = (Number.isFinite(r.dauer_hours) && r.dauer_hours != null ? Number(r.dauer_hours) : diffHM(r.time_von, r.time_bis));
      const eff = Math.max(0, base - Number(r.pause_min || 0)/60);
      const crew = Number(r.crew_size || 1);
      const ma = (Number.isFinite(r.mitarbeiterstunden) && r.mitarbeiterstunden != null) ? Number(r.mitarbeiterstunden) : Math.max(0, eff * crew);
      return {
        Datum: r.datum,
        Nummer: r.baustelle?.[0]?.nummer ?? r.baustelle?.nummer ?? "",
        Baustelle: r.baustelle?.[0]?.name ?? r.baustelle?.name ?? "",
        "Zeit von": toHM(r.time_von),
        "Zeit bis": toHM(r.time_bis),
        "Pause (Min)": Number(r.pause_min || 0),
        Crew: r.crew_size,
        "Stunden (eff.)": Math.round(eff*100)/100,
        "MA-Std (eff.)": Math.round(ma*100)/100,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailEinsaetze), "EinsÃƒÂ¤tze");

    const detailExtras = extras.map((x)=>({ Datum: x.datum, Titel: x.title ?? "", Notiz: x.note ?? "", "Zeit von": x.time_von ?? "", "Zeit bis": x.time_bis ?? "", "Entsorgung (mÃ‚Â³)": Number(x.qty_m3 || 0), Baustelle_ID: x.baustelle_id ?? "" }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailExtras), "Extras");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    res.setHeader("Content-Disposition", `attachment; filename="statistik_${from}_bis_${to}.xlsx"`);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return res.status(200).send(buf);
  } catch (e:any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
