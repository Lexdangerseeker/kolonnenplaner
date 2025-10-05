import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const idsParam = String(req.query.ids || "").trim(); // "id1,id2,..."
    const ids = idsParam ? idsParam.split(",").map(s => s.trim()).filter(Boolean) : [];
    const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE;
    if (!SUPABASE_URL || !SERVICE_ROLE) return res.status(200).json({ items: [] });

    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

    // Abgelaufene Locks ignorieren
    const now = new Date().toISOString();
    let q = sb.from("card_locks").select("*").gt("expires_at", now);
    if (ids.length) q = q.in("baustelle_id", ids);
    const { data, error } = await q;
    if (error) throw error;

    return res.status(200).json({ items: data ?? [] });
  } catch (e: any) {
    return res.status(200).json({ items: [] });
  }
}