// src/pages/api/debug/where.ts
export const runtime = "nodejs";

import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../lib/supabaseAdmin";

type Info = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: string | null;
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "set" | "missing";
    SUPABASE_URL: string | null;
    SUPABASE_SERVICE_ROLE: "set" | "missing";
    TZ: string | null;
  };
  supabase: {
    url_in_use: string | null;
    ok: boolean;
    error?: string;
  };
  counts?: {
    mitarbeiter: number | null;
    baustelle: number | null;
    einsatz: number | null;
    einsatz_extra: number | null;
    einsatz_arbeitszeit: number | null;
  };
  sample?: {
    mitarbeiter_namen: string[];
    baustellen: { nummer: string | null; name: string | null }[];
  };
};

export default async function handler(
  _req: NextApiRequest,
  res: NextApiResponse<Info | { error: string }>
) {
  try {
    const envInfo: Info["env"] = {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? null,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? "set" : "missing",
      SUPABASE_URL: process.env.SUPABASE_URL ?? null,
      SUPABASE_SERVICE_ROLE: process.env.SUPABASE_SERVICE_ROLE ? "set" : "missing",
      TZ: process.env.TZ ?? null,
    };

    const urlInUse =
      process.env.SUPABASE_URL ??
      process.env.NEXT_PUBLIC_SUPABASE_URL ??
      null;

    // Versuche DB zu erreichen
    let supaOk = true;
    let supaErr: string | undefined;
    let counts: Info["counts"] | undefined;
    let sample: Info["sample"] | undefined;

    try {
      const sb = getSupabaseAdmin();

      // Nur COUNT (head), damit’s schnell bleibt
      const tnames = [
        "mitarbeiter",
        "baustelle",
        "einsatz",
        "einsatz_extra",
        "einsatz_arbeitszeit",
      ] as const;

      const results = await Promise.all(
        tnames.map((t) => sb.from(t).select("*", { count: "exact", head: true }))
      );

      counts = {
        mitarbeiter: results[0].count ?? null,
        baustelle: results[1].count ?? null,
        einsatz: results[2].count ?? null,
        einsatz_extra: results[3].count ?? null,
        einsatz_arbeitszeit: results[4].count ?? null,
      };

      // Ein paar Beispiele (ohne sensible Details)
      const m = await sb.from("mitarbeiter").select("nachname").limit(5);
      const b = await sb.from("baustelle").select("nummer,name").limit(5);

      sample = {
        mitarbeiter_namen: (m.data || []).map((x: any) => String(x.nachname || "")),
        baustellen: (b.data || []).map((x: any) => ({
          nummer: x.nummer ?? null,
          name: x.name ?? null,
        })),
      };
    } catch (e: any) {
      supaOk = false;
      supaErr = e?.message || String(e);
    }

    const info: Info = {
      env: envInfo,
      supabase: { url_in_use: urlInUse, ok: supaOk, error: supaErr },
      counts,
      sample,
    };

    res.status(200).json(info);
  } catch (e: any) {
    res.status(500).json({ error: e?.message || String(e) });
  }
}
