// src/pages/api/admin/mitarbeiter/delete.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }
    const { id } = (req.body ?? {}) as { id?: string };
    if (!id) return res.status(400).json({ error: "id fehlt" });

    const sb = getSupabaseAdmin();
    const { error } = await sb.from("mitarbeiter").delete().eq("id", id);
    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json({ ok: true });
  } catch (e:any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
