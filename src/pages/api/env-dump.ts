// /src/pages/api/env-dump.ts
import type { NextApiRequest, NextApiResponse } from "next";

function mask(v?: string | null, keep = 6) {
  if (!v) return null;
  const s = String(v);
  if (s.length <= keep * 2) return s;
  return s.slice(0, keep) + "…" + s.slice(-keep);
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const service = process.env.SUPABASE_SERVICE_ROLE || "";
  const basicU = process.env.BASIC_AUTH_USER || "";
  const basicP = process.env.BASIC_AUTH_PASS || "";

  res.json({
    NODE_ENV: process.env.NODE_ENV,
    VERCEL: process.env.VERCEL,
    SUPABASE_URL_present: !!url,
    SUPABASE_URL_value: url,          // bewusst unmaskiert: soll echte URL zeigen
    NEXT_PUBLIC_SUPABASE_URL_same: process.env.NEXT_PUBLIC_SUPABASE_URL === url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY_present: !!anon,
    NEXT_PUBLIC_SUPABASE_ANON_KEY_masked: mask(anon),
    SUPABASE_SERVICE_ROLE_present: !!service,
    SUPABASE_SERVICE_ROLE_masked: mask(service),
    BASIC_AUTH_USER_present: !!basicU,
    BASIC_AUTH_PASS_present: !!basicP,
  });
}
