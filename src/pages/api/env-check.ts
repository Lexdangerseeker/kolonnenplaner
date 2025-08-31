// src/pages/api/env-check.ts
import type { NextApiRequest, NextApiResponse } from "next";
export default function h(_req: NextApiRequest, res: NextApiResponse) {
  res.status(200).json({
    NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE: !!process.env.SUPABASE_SERVICE_ROLE,
    BASIC_AUTH_USER: !!process.env.BASIC_AUTH_USER,
    BASIC_AUTH_PASS: !!process.env.BASIC_AUTH_PASS,
  });
}
