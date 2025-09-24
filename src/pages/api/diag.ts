// pages/api/diag.ts
import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const envKeys = Object.keys(process.env || {}).filter(k =>
    k.startsWith("NEXT_PUBLIC_") || ["SUPABASE_SERVICE_ROLE"].includes(k)
  );
  res.status(200).json({
    runtime: process.env.NEXT_RUNTIME || "node",
    nodeVersion: process.version,
    vercelUrl: process.env.VERCEL_URL || null,
    host: req.headers.host || null,
    envKeys, // nur Namen, keine Werte
  });
}
