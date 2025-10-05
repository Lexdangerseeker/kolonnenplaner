// src/pages/api/admin/schedule/upsert_next_from_baustellen.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { getSupabaseAdmin } from "../../../../lib/supabaseAdmin";

type BRow = {
  id: string;
  name: string;
  aktiv: boolean | null;
  rhythm_days: number | null;
  durchgaenge: number | null;
  start_date: string | null;
  last_done: string | null;
  plz?: string | null;
};

function addDaysISO(baseISO: string, days: number) {
  const d = new Date(baseISO + "T00:00:00");
  d.setDate(d.getDate() + days);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function toHM(v?: string | null) {
  if (!v) return "";
  const s = String(v);
  return s.length >= 5 ? s.slice(0, 5) : s;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!["POST"].includes(req.method || "")) {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }

  try {
    const sb = getSupabaseAdmin();

    // 1) Baustellen laden (aktiv)
    const { data: baus, error: bErr } = await sb
      .from("baustelle")
      .select(
        "id, name, aktiv, rhythm_days, durchgaenge, start_date, last_done, plz"
      )
      .eq("aktiv", true);

    if (bErr) return res.status(502).json({ stage: "load_baustelle", error: bErr.message });

    const out = {
      processed: 0,
      inserted: 0,
      replaced: 0,
      skipped_no_interval: [] as string[],
      details: [] as Array<{ id: string; name: string; next: string }>,
    };

    const today = todayISO();

    for (const b of (baus || []) as BRow[]) {
      // Intervall bestimmen
      let interval = Number(b.rhythm_days || 0);
      if (!interval && b.durchgaenge && b.durchgaenge > 0) {
        interval = Math.max(7, Math.round(365 / b.durchgaenge));
      }
      if (!interval || interval <= 0) {
        out.skipped_no_interval.push(`${b.name} (${b.id})`);
        continue;
      }

      // Basisdatum: last_done -> letzter erledigter Einsatz -> start_date -> heute
      let baseISO = (b.last_done && b.last_done.slice(0, 10)) || null;

      if (!baseISO) {
        const last = await sb
          .from("einsatz")
          .select("ist_datum, datum, status")
          .eq("baustelle_id", b.id)
          .eq("status", "erledigt")
          .order("ist_datum", { ascending: false, nullsFirst: false })
          .order("datum", { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle();
        if (last.data) {
          baseISO = (last.data.ist_datum || last.data.datum)?.slice(0, 10) || null;
        }
      }
      if (!baseISO) baseISO = (b.start_date || today).slice(0, 10);

      const nextISO = addDaysISO(baseISO, interval);

      // 2) Existierende offene EinsÃƒÂ¤tze der Baustelle holen
      const existing = await sb
        .from("einsatz")
        .select("id, datum, time_von, status")
        .eq("baustelle_id", b.id)
        .neq("status", "erledigt");

      if (existing.error) {
        return res.status(502).json({ stage: "load_existing", error: existing.error.message, baustelle: b.id });
      }

      const list = (existing.data || []).map((r: any) => ({
        id: r.id as string,
        datum: (r.datum as string)?.slice(0, 10),
        time_von: toHM(r.time_von),
      }));

      const targetTimeVon = "07:00";
      const targetTimeBis = "15:30";

      // 3) PrÃƒÂ¼fen, ob genau dieser nÃƒÂ¤chste bereits da ist
      const found = list.find((r) => r.datum === nextISO && r.time_von === targetTimeVon);

      if (found) {
        // Alle anderen offenen lÃƒÂ¶schen
        const toDelete = list.filter((r) => r.id !== found.id).map((r) => r.id);
        if (toDelete.length) {
          const del = await sb.from("einsatz").delete().in("id", toDelete);
          if (del.error) {
            return res.status(502).json({ stage: "delete_excess", error: del.error.message, baustelle: b.id });
          }
          out.replaced += toDelete.length;
        }
      } else {
        // Nicht vorhanden: alle offenen lÃƒÂ¶schen und genau einen neuen anlegen
        if (list.length) {
          const del = await sb.from("einsatz").delete().in("id", list.map((r) => r.id));
          if (del.error) {
            return res.status(502).json({ stage: "delete_all", error: del.error.message, baustelle: b.id });
          }
          out.replaced += list.length;
        }
        const ins = await sb
          .from("einsatz")
          .insert({
            baustelle_id: b.id,
            kolonne_id: null,              // <- keine Kolonnenzuweisung
            datum: nextISO,
            time_von: targetTimeVon,
            time_bis: targetTimeBis,
            crew_size: 2,
            status: "geplant",
          })
          .select("id")
          .single();

        if (ins.error) {
          const msg = ins.error.message || "";
          if (!/uniq_einsatz_bau_datum_von/i.test(msg)) {
            return res.status(502).json({ stage: "insert", error: ins.error.message, baustelle: b.id });
          }
        } else {
          out.inserted += 1;
        }
      }

      out.processed += 1;
      out.details.push({ id: b.id, name: b.name, next: nextISO });
    }

    return res.status(200).json(out);
  } catch (e: any) {
    console.error(e);
    return res.status(500).json({ error: e?.message || String(e) });
  }
}
