// src/pages/api/admin/kolonne/create.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res))
    return;

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();
    const { name } = (req.body ?? {}) as { name?: string };
    const trimmed = (name ?? "").trim();
    if (!trimmed) return res.status(400).json({ error: "Name required." });

    const { data, error } = await sb
      .from("kolonne")
      .insert({ name: trimmed })
      .select()
      .single();
    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json({ ok: true, kolonne: data });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err?.message ?? String(err) });
  }
}
