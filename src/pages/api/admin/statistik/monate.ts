import type { NextApiRequest, NextApiResponse } from "next";

/**
 * Liefert Monatszeiten (Soll/Ist/Delta) pro Mitarbeiter für ein Jahr.
 * Momentan defensiver Fallback: Wenn keine Datenquelle erreichbar ist, leere items-Liste.
 * Response: { items: [{ mitarbeiter_id, name, monat, soll_stunden, ist_stunden, delta_stunden }] }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const year = String(req.query.year || "").trim();

  // OPTIONAL: Wenn du später eine echte Quelle hast, hier einbauen (Supabase/Interner Endpoint)
  // Bis dahin: stabiler Rückgabewert, damit das Frontend nicht crasht.
  return res.status(200).json({ items: [] });
}