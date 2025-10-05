// src/lib/storage.ts
import { supabase } from "./supabaseBrowser";

/** Bild in den Bucket "baustellen" laden und einen Datensatz in "upload" schreiben. */
export async function uploadEinsatzFoto(opts: {
  einsatzId: string;
  baustelleId: string;
  file: File;
}) {
  const { einsatzId, baustelleId, file } = opts;
  const sb = supabase();

  const ext = (file.name.split(".").pop() || "bin").toLowerCase();
  const key = `einsatz/${einsatzId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.${ext}`;

  // Datei hochladen
  const { error: upErr } = await sb.storage
    .from("baustellen")
    .upload(key, file, {
      upsert: false,
      contentType: file.type,
      cacheControl: "3600",
    });
  if (upErr) throw upErr;

  // Metadaten speichern
  const { error: recErr } = await sb.from("upload").insert({
    einsatz_id: einsatzId,
    baustelle_id: baustelleId,
    storage_key: key,
    mime: file.type,
  });
  if (recErr) throw recErr;

  return key;
}

/** Öffentliche URL für ein Objekt im Bucket "baustellen". */
export function getPublicUrl(key: string) {
  const sb = supabase();
  return sb.storage.from("baustellen").getPublicUrl(key).data.publicUrl;
}
