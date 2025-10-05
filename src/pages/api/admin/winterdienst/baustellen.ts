import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";
const sb = getSupabaseAdmin();

type Row = {
  id?: string;
  projektnr?: string | null;
  kunden_nr?: string | null;
  name?: string | null;
  adresse?: string | null;
  plz?: string | null;
  ort?: string | null;
  kolonne?: number | null;
  reihenfolge?: number | null;
  aktiv?: boolean | null;
  hinweis?: string | null;
  wurfzettel_hinweis?: string | null;
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "GET") {
      const { data, error } = await sb
        .from("baustelle_winterdienst")
        .select("id, projektnr, kunden_nr, name, adresse, plz, ort, kolonne, reihenfolge, aktiv, hinweis, wurfzettel_hinweis, created_at")
        .order("kolonne", { ascending: true })
        .order("reihenfolge", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      const items = (data || []).map((x: any) => ({ ...x, aktiv: x.aktiv !== false }));
      return res.status(200).json({ items });
    }

    if (req.method === "POST") {
      const b = (req.body || {}) as Row;
      const row: Row = {
        projektnr: b.projektnr ?? null,
        kunden_nr: b.kunden_nr ?? null,
        name: (b.name ?? "").toString(),
        adresse: b.adresse ?? null,
        plz: b.plz ?? null,
        ort: b.ort ?? null,
        kolonne: b.kolonne == null || b.kolonne === ("" as any) ? null : Number(b.kolonne),
        reihenfolge: b.reihenfolge == null || b.reihenfolge === ("" as any) ? null : Number(b.reihenfolge),
        aktiv: b.aktiv === false ? false : true,
        hinweis: b.hinweis ?? null,
        wurfzettel_hinweis: b.wurfzettel_hinweis ?? null,
      };
      if (!row.name) return res.status(400).json({ error: "name required" });
      const { error } = await sb.from("baustelle_winterdienst").insert([row]);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    if (req.method === "PUT") {
      const b = (req.body || {}) as Row;
      const id = String((b as any).id || "");
      if (!id) return res.status(400).json({ error: "id required" });

      const patch: Row = {
        projektnr: b.projektnr ?? null,
        kunden_nr: b.kunden_nr ?? null,
        name: b.name ?? null,
        adresse: b.adresse ?? null,
        plz: b.plz ?? null,
        ort: b.ort ?? null,
        kolonne: b.kolonne == null || (b.kolonne as any) === "" ? null : Number(b.kolonne),
        reihenfolge: b.reihenfolge == null || (b.reihenfolge as any) === "" ? null : Number(b.reihenfolge),
        aktiv: b.aktiv === false ? false : true,
        hinweis: b.hinweis ?? null,
        wurfzettel_hinweis: b.wurfzettel_hinweis ?? null,
      };

      const { error } = await sb.from("baustelle_winterdienst").update(patch).eq("id", id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    if (req.method === "PATCH") {
      const b = (req.body || {}) as any;
      const id = String(b.id || "");
      if (!id) return res.status(400).json({ error: "id required" });

      // 1) Aktiv-Flag toggeln/setzen
      if (typeof b.aktiv !== "undefined") {
        const aktiv = b.aktiv === false ? false : true;
        const { error } = await sb.from("baustelle_winterdienst").update({ aktiv }).eq("id", id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      // 2) Reihenfolge direkt setzen
      if (typeof b.reihenfolge !== "undefined") {
        const r = b.reihenfolge == null || b.reihenfolge === "" ? null : Number(b.reihenfolge);
        const { error } = await sb.from("baustelle_winterdienst").update({ reihenfolge: r }).eq("id", id);
        if (error) throw error;
        return res.status(200).json({ ok: true });
      }

      // 3) Reihenfolge shiften (shift = +1 oder -1)
      if (typeof b.shift !== "undefined") {
        const sh = Number(b.shift) || 0;
        const { data: cur, error: e1 } = await sb.from("baustelle_winterdienst").select("reihenfolge").eq("id", id).maybeSingle();
        if (e1) throw e1;
        const curR = (cur?.reihenfolge ?? 0) as number;
        const nextR = curR + sh;
        const { error } = await sb.from("baustelle_winterdienst").update({ reihenfolge: nextR }).eq("id", id);
        if (error) throw error;
        return res.status(200).json({ ok: true, reihenfolge: nextR });
      }

      return res.status(400).json({ error: "no op" });
    }

    if (req.method === "DELETE") {
      const id = String(req.query.id || "");
      if (!id) return res.status(400).json({ error: "id required" });
      const { error } = await sb.from("baustelle_winterdienst").delete().eq("id", id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e: any) {
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
