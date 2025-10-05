import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabaseBrowser";

export default function KolonnenPage() {
  const sb = useMemo(() => supabase(), []);
  const [items, setItems] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const { data, error } = await sb
      .from("kolonne")
      .select("id,name")
      .order("name");
    if (error) setErr(error.message);
    setItems(data || []);
  }
  useEffect(() => {
    load();
  }, []);

  async function addKolonne(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setErr(null);
    const { error } = await sb.from("kolonne").insert({ name: name.trim() });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setName("");
    load();
  }

  return (
    <main className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Kolonnen</h1>

      <form onSubmit={addKolonne} className="flex gap-2 mb-4">
        <input
          className="border rounded px-3 py-2 flex-1"
          placeholder="Neue Kolonne (z. B. A)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button disabled={busy} className="border rounded px-4 py-2">
          {busy ? "Speichere…" : "Anlegen"}
        </button>
      </form>

      {err && <div className="text-sm text-red-600 mb-2">{err}</div>}

      <ul className="space-y-2">
        {items.map((k) => (
          <li key={k.id} className="border rounded px-3 py-2">
            <strong>{k.name}</strong>
          </li>
        ))}
        {items.length === 0 && (
          <li className="text-sm opacity-70">Noch keine Kolonnen.</li>
        )}
      </ul>
    </main>
  );
}
