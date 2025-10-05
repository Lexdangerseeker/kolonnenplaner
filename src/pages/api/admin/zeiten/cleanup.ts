import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

const MIN_PER_Q = 15;
const WINTER_LIMIT_MIN = 7 * 60 + 30; // 07:30

function toYMD(d: Date): string {
  const y = d.getFullYear(); const m = String(d.getMonth()+1).padStart(2,"0"); const day = String(d.getDate()).padStart(2,"0");
  return `${y}-${m}-${day}`;
}
function addDays(d: Date, n: number): Date { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate()+n); return x; }
function parseMonthRange(month: string): { from: string; to: string; days: string[] } {
  const [Y, M] = month.split("-").map((v) => parseInt(v, 10));
  const start = new Date(Y, M-1, 1); const end = new Date(Y, M, 0); const days: string[] = [];
  for (let d = new Date(start); d <= end; d = addDays(d, 1)) days.push(toYMD(d));
  return { from: toYMD(start), to: toYMD(end), days };
}
function hmToMin(hm: string | null): number | null {
  if (hm == null) return null;
  const s = String(hm).trim().replace(".", ":");
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (!m) return null;
  const h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (Number.isNaN(h) || Number.isNaN(mi)) return null;
  return h * 60 + mi; // Sekunden ignorieren
}
function roundQuarter(mins: number) { return Math.max(0, Math.round(mins / MIN_PER_Q) * MIN_PER_Q); }
function hasWinterTag(note?: string | null) { if (!note) return false; return /\[#winter\]|\B#winter\b/i.test(note); }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const sb = getSupabaseAdmin();
  if (req.method === "GET") {
    try {
      const monthParam = String(req.query.month || "").trim();
      const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : toYMD(new Date()).slice(0,7);
      const { from, to } = parseMonthRange(month);

      // Rohdaten holen
      const q = await sb
        .from("ma_arbeitszeit")
        .select("id, ma_id, datum, art, time_von, time_bis, pause_min, note, created_at")
        .gte("datum", from).lte("datum", to);
      if (q.error) return res.status(400).json({ error: q.error.message });

      const rows = (q.data || []) as any[];

      // Doppelte "arbeit"-EintrÃ¤ge je (ma_id, datum)
      type Key = string;
      const map: Record<Key, any[]> = {};
      for (const r of rows) {
        const key = `${r.ma_id}__${r.datum}`;
        map[key] = map[key] || [];
        if (r.art === "arbeit") map[key].push(r);
      }
      const dupe_days = Object.entries(map)
        .filter(([, arr]) => arr.length > 1)
        .map(([key, arr]) => {
          const [ma_id, datum] = key.split("__");
          const items = [...arr].sort((a,b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
          // Vorschlag: alles lÃ¶schen auÃŸer dem NEUESTEN
          const delete_suggestion_ids = items.slice(0, -1).map(x => x.id);
          return { ma_id, datum, count: arr.length, items, delete_suggestion_ids };
        });

      // Long days (> 12h Ist) je (ma_id, datum) nach deiner Logik
      type DayKey = string;
      const daySum: Record<DayKey, number> = {};
      for (const r of rows) {
        if (r.art !== "arbeit") continue;
        const start = hmToMin(r.time_von); const end = hmToMin(r.time_bis);
        const pause = Number(r.pause_min ?? 0);
        if (start == null || end == null) continue;
        const raw = Math.max(0, end - start);
        const net = Math.max(0, raw - pause);
        let weighted = net;
        if (hasWinterTag(r.note)) {
          const early = Math.max(0, Math.min(end, WINTER_LIMIT_MIN) - Math.min(start, WINTER_LIMIT_MIN));
          weighted = net + Math.max(0, early);
        }
        const mins = roundQuarter(weighted);
        const key: DayKey = `${r.ma_id}__${r.datum}`;
        daySum[key] = (daySum[key] || 0) + mins;
      }
      const long_days = Object.entries(daySum)
        .filter(([, mins]) => mins > 12 * 60)
        .map(([key, mins]) => {
          const [ma_id, datum] = key.split("__");
          return { ma_id, datum, ist_h: +(mins / 60).toFixed(2) };
        })
        .sort((a,b) => (a.datum < b.datum ? 1 : -1));

      return res.status(200).json({ month, from, to, dupe_days, long_days });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || String(e) });
    }
  }

  if (req.method === "POST") {
    try {
      const ids = Array.isArray((req.body || {}).delete_ids) ? (req.body.delete_ids as string[]) : [];
      if (!ids.length) return res.status(400).json({ error: "delete_ids[] fehlt oder leer" });

      const del = await sb.from("ma_arbeitszeit").delete().in("id", ids);
      if (del.error) return res.status(400).json({ error: del.error.message });

      return res.status(200).json({ deleted: del.count ?? ids.length, ids });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || String(e) });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).end();
}
