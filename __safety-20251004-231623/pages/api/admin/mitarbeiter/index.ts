// src/pages/api/admin/mitarbeiter/index.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const sb = getSupabaseAdmin();

    const includePin = String(req.query.includePin || "0") === "1";
    const presenceWindowMin = Math.max(1, Math.min(15, Number(req.query.presenceWindowMin ?? 2)));

    const sel = ["id", "name", "nachname", "aktiv"];
    if (includePin) sel.push("pin"); // Achtung: klartext-PIN nur für Admin-UI

    const q = await sb.from("mitarbeiter").select(sel.join(",")).order("nachname", { ascending: true });
    if (q.error) return res.status(500).json({ error: q.error.message });

    // Präsenz in den letzten X Minuten
    const sinceISO = new Date(Date.now() - presenceWindowMin * 60 * 1000).toISOString();
    const pq = await sb
      .from("ma_presence")
      .select("mitarbeiter_id,last_seen")
      .gte("last_seen", sinceISO);

    const onlineSet = new Set<string>();
    const lastSeenMap = new Map<string, string>();
    if (!pq.error) {
      (pq.data || []).forEach((r: any) => {
        const id = String(r.mitarbeiter_id);
        const ls = String(r.last_seen);
        onlineSet.add(id);
        const prev = lastSeenMap.get(id);
        if (!prev || ls > prev) lastSeenMap.set(id, ls);
      });
    }

    const items = (q.data || []).map((m: any) => ({
      id: m.id,
      name: m.name ?? null,
      nachname: m.nachname ?? null,
      aktiv: !!m.aktiv,
      pin: includePin ? (m.pin ?? null) : undefined,
      online: onlineSet.has(m.id),
      last_seen: lastSeenMap.get(m.id) || null,
    }));

    return res.status(200).json({ ok: true, count: items.length, since: sinceISO, items });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
