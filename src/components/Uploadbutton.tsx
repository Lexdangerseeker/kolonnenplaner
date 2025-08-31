import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
const s = () =>
  createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
export function UploadButton({
  baustelle_id,
  einsatz_id,
}: {
  baustelle_id?: string;
  einsatz_id?: string;
}) {
  const [busy, setBusy] = useState(false);
  const handle = async (file: File) => {
    setBusy(true);
    const sb = s();
    const key = `baustellen/${crypto.randomUUID()}-${file.name}`;
    const { error } = await sb.storage.from("baustellen").upload(key, file);
    if (error) {
      alert(error.message);
      setBusy(false);
      return;
    }
    await sb
      .from("upload")
      .insert({ baustelle_id, einsatz_id, storage_key: key, mime: file.type });
    setBusy(false);
  };
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer">
      <input
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handle(f);
        }}
      />
      <span className="border rounded px-3 py-1">
        {busy ? "Lädt…" : "Bild/PDF hochladen"}
      </span>
    </label>
  );
}
