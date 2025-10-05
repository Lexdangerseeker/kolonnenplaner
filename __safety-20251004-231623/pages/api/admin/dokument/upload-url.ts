// src/pages/api/admin/dokument/upload-url.ts
export const runtime = "nodejs";
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
import { assertBasicAuth } from "../_basicAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (typeof assertBasicAuth === "function" && !assertBasicAuth(req, res)) return;
  if (req.method !== "POST") return res.status(405).end();

  const { mitarbeiter_id, filename } = req.body || {};
  if (!mitarbeiter_id || !filename) return res.status(400).json({ error: "mitarbeiter_id & filename erforderlich" });

  const sb = getSupabaseAdmin();
  const key = `personal/${mitarbeiter_id}/${Date.now()}_${filename}`;
  const { data, error } = await sb.storage.from("personal").createSignedUploadUrl(key);
  if (error) return res.status(502).json({ error: error.message });

  res.status(200).json({ ok: true, path: key, signedUrl: data.signedUrl, token: data.token });
}
