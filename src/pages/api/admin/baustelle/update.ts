// src/pages/api/admin/baustelle/update.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // optionaler BasicAuth-Check – falls dein Helper existiert
  if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res))
    return;

  if (!["POST", "PUT", "PATCH"].includes(req.method ?? "")) {
    res.setHeader("Allow", "POST, PUT, PATCH");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();
    const { id, ...payload } = (req.body ?? {}) as Record<string, any>;
    if (!id) return res.status(400).json({ error: "Missing 'id'." });

    // Strings trimmen, leere Strings -> null
    const clean: Record<string, any> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (typeof v === "string") {
        const t = v.trim();
        clean[k] = t === "" ? null : t;
      } else {
        clean[k] = v === "" ? null : v;
      }
    }

    const { data, error } = await sb
      .from("baustelle")
      .update(clean)
      .eq("id", id)
      .select()
      .single();
    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json({ ok: true, baustelle: data });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err?.message ?? String(err) });
  }
}
