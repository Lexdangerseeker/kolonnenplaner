// app/api/diag/route.ts
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const envKeys = Object.keys(process.env || {}).filter(k =>
    k.startsWith("NEXT_PUBLIC_") || ["SUPABASE_SERVICE_ROLE"].includes(k)
  );
  return NextResponse.json({
    runtime: process.env.NEXT_RUNTIME || "node",
    nodeVersion: process.version,
    vercelUrl: process.env.VERCEL_URL || null,
    host: url.host,
    envKeys, // nur Namen, keine Werte
  });
}
