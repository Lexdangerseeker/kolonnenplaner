import type { NextApiRequest, NextApiResponse } from "next";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const { baustelle_id, locked_by, locked_by_user, ttl_sec = 1800 } = req.body || {};
    if (!baustelle_id || !locked_by) return res.status(400).json({ error: "baustelle_id and locked_by required" });

    const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE;
    if (!SUPABASE_URL || !SERVICE_ROLE) return res.status(200).json({ ok: true });

    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

    const expires = new Date(Date.now() + Math.max(60, Number(ttl_sec)) * 1000).toISOString();

    const { data, error } = await sb
      .from("card_locks")
      .upsert({
        baustelle_id,
        locked_by,
        locked_by_user: locked_by_user ?? null,
        locked_at: new Date().toISOString(),
        expires_at: expires,
      }, { onConflict: "baustelle_id" })
      .select("*")
      .single();
    if (error) throw error;

    return res.status(200).json({ item: data });
  } catch (e: any) {
    return res.status(200).json({ ok: false, error: e?.message || String(e) });
  }
}