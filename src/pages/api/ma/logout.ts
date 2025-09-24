// src/pages/api/ma/logout.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { clearSession } from "../../../lib/maAuth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method && req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  clearSession(res);
  return res.status(200).json({ ok: true });
}
