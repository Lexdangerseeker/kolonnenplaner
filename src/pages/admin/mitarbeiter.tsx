// src/pages/admin/mitarbeiter.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminNav from "@/components/AdminNav";

type Mit = {
  id: string;
  name?: string | null;
  nachname?: string | null;
  aktiv?: boolean | null;
  pin?: string | null;      // nur wenn includePin=1
  online?: boolean;
  last_seen?: string | null;
};

function fmtRel(iso?: string | null) {
  if (!iso) return "â€”";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return `${h}h`;
}

export default function AdminMitarbeiterPage() {
  const [items, setItems] = useState<Mit[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [showPin, setShowPin] = useState<Record<string, boolean>>({});
  const [editPin, setEditPin] = useState<Record<string, string>>({});

  async function load() {
    setErr(null);
    setLoading(true);
    try {
      const url = `/api/admin/mitarbeiter?includePin=1&presenceWindowMin=2`;
      const r = await fetch(url, { cache: "no-store" });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Fehler beim Laden");
      const list: Mit[] = Array.isArray(js.items) ? js.items : [];
      setItems(list);

      // Pins in Editfelder spiegeln
      const p: Record<string, string> = {};
      list.forEach((m) => { p[m.id] = String(m.pin ?? ""); });
      setEditPin(p);
    } catch (e: any) {
      setErr(e?.message || String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  async function savePin(id: string) {
    try {
      const pin = (editPin[id] ?? "").trim();
      const r = await fetch("/api/admin/mitarbeiter/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, pin }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Speichern fehlgeschlagen");
      await load();
    } catch (e: any) {
      alert(e?.message || String(e));
    }
  }

  async function toggleAktiv(id: string, aktiv: boolean) {
    try {
      const r = await fetch("/api/admin/mitarbeiter/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, aktiv }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Status Ã¤ndern fehlgeschlagen");
      await load();
    } catch (e: any) {
      alert(e?.message || String(e));
    }
  }

  async function deleteMit(id: string) {
    if (!confirm("Diesen Mitarbeiter wirklich lÃ¶schen?")) return;
    try {
      const r = await fetch("/api/admin/mitarbeiter/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) {
        // 409 = verknÃ¼pfte Daten (FK)
        if (r.status === 409) {
          alert(js?.error || "Mitarbeiter kann nicht gelÃ¶scht werden. Bitte erst verknÃ¼pfte Daten entfernen oder Mitarbeiter inaktiv setzen.");
          return;
        }
        throw new Error(js?.error || "LÃ¶schen fehlgeschlagen");
      }
      await load();
    } catch (e: any) {
      alert(e?.message || String(e));
    }
  }

  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(load, 15_000); // PrÃ¤senz 15s refresh
    return () => clearInterval(t);
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((m) =>
      [m.name ?? "", m.nachname ?? ""].some((v) => v.toLowerCase().includes(s))
    );
  }, [items, q]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <header className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-bold">Mitarbeiter</h1>
        <AdminNav />
      </header>

      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b flex flex-wrap gap-3 items-end">
          <div className="font-semibold">Liste</div>
          <div className="ml-auto flex items-center gap-2">
            <input
              className="border rounded px-2 py-1 text-sm"
              placeholder="Suchen (Name/Nachname)â€¦"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button className="border rounded px-3 py-1 text-sm" onClick={load} disabled={loading}>
              {loading ? "Aktualisiereâ€¦" : "Aktualisieren"}
            </button>
          </div>
        </div>

        {err && <div className="p-4 text-sm text-red-700">Fehler: {err}</div>}
        {!err && loading && <div className="p-4 text-sm">Ladeâ€¦</div>}
        {!err && !loading && filtered.length === 0 && (
          <div className="p-4 text-sm opacity-70">Keine EintrÃ¤ge.</div>
        )}

        {!err && !loading && filtered.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-black/5">
                  <th className="text-left px-3 py-2">Online</th>
                  <th className="text-left px-3 py-2">Name</th>
                  <th className="text-left px-3 py-2">Nachname</th>
                  <th className="text-left px-3 py-2">PIN</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => (
                  <tr key={m.id} className="border-t align-top">
                    {/* Online-Ampel */}
                    <td className="px-3 py-2">
                      <span
                        title={m.last_seen ? `zuletzt vor ${fmtRel(m.last_seen)}` : "â€”"}
                        className={`inline-block w-3 h-3 rounded-full ${m.online ? "bg-green-500" : "bg-gray-300"}`}
                      />
                    </td>

                    {/* Name */}
                    <td className="px-3 py-2">{m.name ?? "â€”"}</td>
                    <td className="px-3 py-2">{m.nachname ?? "â€”"}</td>

                    {/* PIN anzeigen/Ã¤ndern */}
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          className="border rounded px-2 py-1 text-sm font-mono w-28"
                          type={showPin[m.id] ? "text" : "password"}
                          value={editPin[m.id] ?? ""}
                          onChange={(e) =>
                            setEditPin((s) => ({ ...s, [m.id]: e.target.value.replace(/\D/g, "").slice(0, 4) }))
                          }
                          placeholder="****"
                        />
                        <button
                          className="border rounded px-2 py-1 text-xs"
                          onClick={() => setShowPin((s) => ({ ...s, [m.id]: !s[m.id] }))}
                        >
                          {showPin[m.id] ? "verbergen" : "zeigen"}
                        </button>
                        <button className="border rounded px-2 py-1 text-xs" onClick={() => savePin(m.id)}>
                          Speichern
                        </button>
                      </div>
                    </td>

                    {/* Aktiv/Inaktiv + Button */}
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            m.aktiv ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"
                          }`}
                        >
                          {m.aktiv ? "aktiv" : "inaktiv"}
                        </span>
                        <button
                          className="border rounded px-2 py-1 text-xs"
                          onClick={() => toggleAktiv(m.id, !m.aktiv)}
                          title={m.aktiv ? "Inaktiv setzen" : "Aktivieren"}
                        >
                          {m.aktiv ? "Inaktiv setzen" : "Aktivieren"}
                        </button>
                      </div>
                    </td>

                    {/* Aktionen */}
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2 justify-end">
                        <Link className="underline" href={`/admin/mitarbeiter?id=${m.id}`}>
                          Ã–ffnen
                        </Link>
                        <Link className="underline" href={`/admin/mitarbeiter_edit?id=${m.id}`}>
                          Bearbeiten
                        </Link>
                        <button
                          className="border rounded px-2 py-1 text-xs text-red-700"
                          onClick={() => deleteMit(m.id)}
                        >
                          LÃ¶schen
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t bg-black/5">
                  <td className="px-3 py-2 text-right font-semibold" colSpan={6}>
                    Gesamt: {filtered.length}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
