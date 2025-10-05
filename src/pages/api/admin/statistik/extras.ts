import type { NextApiRequest, NextApiResponse } from "next";

/**
 * Liefert zusätzliche Arbeiten (Extras) im Zeitraum als einfache Liste für die Admin-Statistik.
 * Versucht zuerst, intern den bestehenden MA-Endpoint /api/ma/extra/list zu nutzen.
 * Fallback: direkter Supabase-Zugriff (wenn ENV vorhanden). Sonst: leere Liste.
 *
 * Response-Shape auf Frontend abgestimmt:
 * { items: [{ id, datum, baustelle, titel, menge, notiz, stunden }] }
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const from = (req.query.from as string) || null;
  const to = (req.query.to as string) || null;

  // 1) interner Proxy auf /api/ma/extra/list (falls vorhanden)
  const base = process.env.INTERNAL_BASE_URL || (`http://${req.headers.host}`);
  try {
    const url = new URL("/api/ma/extra/list", base);
    if (from) url.searchParams.set("from", from);
    if (to) url.searchParams.set("to", to);
    const r = await fetch(url.toString(), { headers: { "x-internal": "1" }, cache: "no-store" });
    if (r.ok) {
      const js = await r.json();
      const rows: any[] = js?.items ?? js?.data ?? [];
      const items = rows.map((x: any) => ({
        id: x.id,
        datum: x.datum ?? null,
        baustelle: x.baustelle
          ? (x.baustelle.nummer ? `${x.baustelle.nummer} · ${x.baustelle.name ?? ""}` : (x.baustelle.name ?? ""))
          : (x.baustelle_name ?? x.baustelle_nummer ?? ""),
        titel: x.title ?? x.titel ?? "",
        menge: x.qty_m3 ?? x.menge ?? null,
        notiz: x.note ?? x.material_text ?? null,
        stunden: x.stunden ?? null,
      }));
      return res.status(200).json({ items });
    }
  } catch {
    // still try supabase
  }

  // 2) Fallback: direkter Supabase-Zugriff (nur wenn ENV ok)
  if (process.env.SUPABASE_DISABLE === "1") {
    return res.status(200).json({ items: [] });
  }
  const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE;
  if (SUPABASE_URL && SERVICE_ROLE) {
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const sb = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

      // Grunddaten laden
      let q = sb.from("einsatz_extra").select("id, datum, time_von, time_bis, qty_m3, material_text, baustelle_id").order("datum", { ascending: true });
      if (from) q = q.gte("datum", from);
      if (to) q = q.lte("datum", to);
      const { data, error } = await q;
      if (error) throw error;

      // Baustellennamen nachziehen
      const ids = Array.from(new Set((data ?? []).map((r: any) => r.baustelle_id).filter(Boolean)));
      let nameMap: Record<string, string> = {};
      if (ids.length) {
        const { data: bs } = await sb.from("baustellen").select("id, nummer, name").in("id", ids);
        if (bs) {
          for (const b of bs) {
            nameMap[b.id] = b.nummer != null ? `${b.nummer} · ${b.name ?? ""}` : (b.name ?? "");
          }
        }
      }

      const items = (data ?? []).map((x: any) => ({
        id: x.id,
        datum: x.datum ?? null,
        baustelle: nameMap[x.baustelle_id] || "",
        titel: "",
        menge: x.qty_m3 ?? null,
        notiz: x.material_text ?? null,
        stunden: null,
      }));

      return res.status(200).json({ items });
    } catch {
      // fällt unten auf leere Liste zurück
    }
  }

  // 3) letzter Fallback: leere Liste (aber 200 & gültiges JSON, damit kein HTML->JSON Fehler)
  return res.status(200).json({ items: [] });
}