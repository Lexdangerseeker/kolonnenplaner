// src/pages/api/ma/logout.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { setCookie } from "../../../../lib/maAuth";

const COOKIE_NAME = "ma_sess";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Max-Age 0 => löschen
  setCookie(res, COOKIE_NAME, "", 0);
  res.status(200).json({ ok: true });
}
