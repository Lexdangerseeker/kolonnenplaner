// src/pages/admin/stammdaten.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminNav from "@/components/AdminNav";

type Mit = {
  id: string;
  name?: string | null;
  nachname?: string | null;
  aktiv?: boolean | null;
  pin?: string | null;          // nur wenn includePin=1
  online?: boolean;
  last_seen?: string | null;
};

function fmtRel(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const s = Math.round(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return `${h}h`;
}

export default function AdminStammdatenPage() {
  // --- Liste / Suche ---
  const [items, setItems] = useState<Mit[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [showPin, setShowPin] = useState<Record<string, boolean>>({});
  const [editPin, setEditPin] = useState<Record<string, string>>({});

  // --- Formular "Mitarbeiter anlegen" (Felder wie in mitarbeiter_edit.tsx) ---
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState<any>({
    name: "", nachname: "", aktiv: true, pin: "",
    mitarbeiternr: "", steuer_id: "", email: "",
    tel: "", mobil: "",
    strasse: "", hausnummer: "", plz: "", ort: "",
    notiz: "",
    geburtsdatum: "",                 // YYYY-MM-DD
    fuehrerschein_klassen: "",        // "B, BE, C1E"
    iban: "", bic: "",
    notfall_name: "", notfall_tel: "", notfall_beziehung: ""
  });

  // ===== Laden der Liste (wie /admin/mitarbeiter) =====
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

  // ===== Aktionen bestehende MA (PIN speichern, Aktiv toggeln, Löschen) =====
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
      if (!r.ok) throw new Error(js?.error || "Status ändern fehlgeschlagen");
      await load();
    } catch (e: any) {
      alert(e?.message || String(e));
    }
  }

  async function deleteMit(id: string) {
    if (!confirm("Diesen Mitarbeiter wirklich löschen?")) return;
    try {
      const r = await fetch("/api/admin/mitarbeiter/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (r.status === 409) {
          alert(js?.error || "Mitarbeiter kann nicht gelöscht werden. Bitte verknüpfte Daten entfernen oder inaktiv setzen.");
          return;
        }
        throw new Error(js?.error || "Löschen fehlgeschlagen");
      }
      await load();
    } catch (e: any) {
      alert(e?.message || String(e));
    }
  }

  // ===== Mitarbeiter ANLEGEN (neu) =====
  async function createMit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null); setBusy(true);
    try {
      const payload = { ...form, pin: (form.pin || "").replace(/\D/g, "").slice(0, 6) };
      if (!payload.nachname?.trim()) throw new Error("Nachname (Login) ist erforderlich.");
      if (!(payload.pin?.length >= 4)) throw new Error("PIN muss mindestens 4-stellig sein.");

      // Erwartete API: /api/admin/mitarbeiter/create
      const r = await fetch("/api/admin/mitarbeiter/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Anlegen fehlgeschlagen");

      // Formular zurücksetzen & Liste neu laden
      setForm({
        name: "", nachname: "", aktiv: true, pin: "",
        mitarbeiternr: "", steuer_id: "", email: "",
        tel: "", mobil: "",
        strasse: "", hausnummer: "", plz: "", ort: "",
        notiz: "",
        geburtsdatum: "", fuehrerschein_klassen: "",
        iban: "", bic: "",
        notfall_name: "", notfall_tel: "", notfall_beziehung: ""
      });
      await load();
      setMsg("Mitarbeiter angelegt.");
    } catch (e:any) {
      setErr(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(load, 15_000); // Präsenz 15s refresh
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
        <h1 className="text-2xl font-bold">Admin · Stammdaten</h1>
        <AdminNav />
      </header>

      {/* Meldungen */}
      {msg && <div className="p-2 rounded border bg-green-50 text-sm">{msg}</div>}
      {err && <div className="p-2 rounded border bg-red-50 text-sm">{err}</div>}

      {/* === NEU ANLEGEN === */}
      <section className="rounded-xl border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <h2 className="font-semibold">Mitarbeiter anlegen</h2>
          <div className="text-xs opacity-70">Pflicht: Nachname & PIN (≥ 4 Ziffern)</div>
        </div>
        <form onSubmit={createMit} className="p-4 grid md:grid-cols-3 gap-3">
          {/* Basis */}
          <label className="grid gap-1">
            <span className="text-sm">Name (Vorname Nachname)</span>
            <input className="border rounded px-2 py-1" value={form.name}
              onChange={e=>setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Nachname (Login)*</span>
            <input className="border rounded px-2 py-1" required value={form.nachname}
              onChange={e=>setForm({ ...form, nachname: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Aktiv</span>
            <select className="border rounded px-2 py-1" value={form.aktiv ? "1":"0"}
              onChange={e=>setForm({ ...form, aktiv: e.target.value==="1" })}>
              <option value="1">Ja</option>
              <option value="0">Nein</option>
            </select>
          </label>

          {/* Login-PIN */}
          <label className="grid gap-1">
            <span className="text-sm">PIN (4–6 stellig)*</span>
            <input className="border rounded px-2 py-1" required value={form.pin}
              onChange={e=>setForm({ ...form, pin: e.target.value.replace(/\D/g,"").slice(0,6) })} placeholder="z. B. 1234" />
          </label>

          {/* Organisatorisch */}
          <label className="grid gap-1">
            <span className="text-sm">Mitarbeiter-Nr.</span>
            <input className="border rounded px-2 py-1" value={form.mitarbeiternr}
              onChange={e=>setForm({ ...form, mitarbeiternr: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Steuer-ID</span>
            <input className="border rounded px-2 py-1" value={form.steuer_id}
              onChange={e=>setForm({ ...form, steuer_id: e.target.value })} />
          </label>

          {/* Kontakt */}
          <label className="grid gap-1">
            <span className="text-sm">E-Mail</span>
            <input className="border rounded px-2 py-1" value={form.email}
              onChange={e=>setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Telefon</span>
            <input className="border rounded px-2 py-1" value={form.tel}
              onChange={e=>setForm({ ...form, tel: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Mobil</span>
            <input className="border rounded px-2 py-1" value={form.mobil}
              onChange={e=>setForm({ ...form, mobil: e.target.value })} />
          </label>

          {/* Adresse */}
          <label className="grid gap-1">
            <span className="text-sm">Straße</span>
            <input className="border rounded px-2 py-1" value={form.strasse}
              onChange={e=>setForm({ ...form, strasse: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Hausnummer</span>
            <input className="border rounded px-2 py-1" value={form.hausnummer}
              onChange={e=>setForm({ ...form, hausnummer: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-2 md:col-span-1">
            <label className="grid gap-1">
              <span className="text-sm">PLZ</span>
              <input className="border rounded px-2 py-1" value={form.plz}
                onChange={e=>setForm({ ...form, plz: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm">Ort</span>
              <input className="border rounded px-2 py-1" value={form.ort}
                onChange={e=>setForm({ ...form, ort: e.target.value })} />
            </label>
          </div>

          {/* Persönlich */}
          <label className="grid gap-1">
            <span className="text-sm">Geburtsdatum</span>
            <input className="border rounded px-2 py-1" type="date" value={form.geburtsdatum || ""}
              onChange={e=>setForm({ ...form, geburtsdatum: e.target.value })} />
          </label>
          <label className="grid gap-1 md:col-span-2">
            <span className="text-sm">Führerschein-Klassen</span>
            <input className="border rounded px-2 py-1" placeholder="z. B. B, BE, C1E" value={form.fuehrerschein_klassen}
              onChange={e=>setForm({ ...form, fuehrerschein_klassen: e.target.value })} />
          </label>

          {/* Bank */}
          <label className="grid gap-1">
            <span className="text-sm">IBAN</span>
            <input className="border rounded px-2 py-1" value={form.iban}
              onChange={e=>setForm({ ...form, iban: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">BIC</span>
            <input className="border rounded px-2 py-1" value={form.bic}
              onChange={e=>setForm({ ...form, bic: e.target.value })} />
          </label>

          {/* Notfall */}
          <label className="grid gap-1">
            <span className="text-sm">Notfall: Name</span>
            <input className="border rounded px-2 py-1" value={form.notfall_name}
              onChange={e=>setForm({ ...form, notfall_name: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Notfall: Telefon</span>
            <input className="border rounded px-2 py-1" value={form.notfall_tel}
              onChange={e=>setForm({ ...form, notfall_tel: e.target.value })} />
          </label>
          <label className="grid gap-1">
            <span className="text-sm">Notfall: Beziehung</span>
            <input className="border rounded px-2 py-1" placeholder="z. B. Ehepartner, Vater, …" value={form.notfall_beziehung}
              onChange={e=>setForm({ ...form, notfall_beziehung: e.target.value })} />
          </label>

          {/* Notiz */}
          <label className="grid gap-1 md:col-span-3">
            <span className="text-sm">Notiz</span>
            <textarea className="border rounded px-2 py-1" rows={3} value={form.notiz || ""}
              onChange={e=>setForm({ ...form, notiz: e.target.value })} />
          </label>

          <div className="md:col-span-3 flex gap-2">
            <button className="border rounded px-3 py-1" type="submit" disabled={busy}>
              {busy ? "Speichere…" : "Anlegen"}
            </button>
            <button className="border rounded px-3 py-1" type="button" onClick={()=>{
              setForm({
                name: "", nachname: "", aktiv: true, pin: "",
                mitarbeiternr: "", steuer_id: "", email: "",
                tel: "", mobil: "",
                strasse: "", hausnummer: "", plz: "", ort: "",
                notiz: "",
                geburtsdatum: "", fuehrerschein_klassen: "",
                iban: "", bic: "",
                notfall_name: "", notfall_tel: "", notfall_beziehung: ""
              });
              setMsg(null); setErr(null);
            }}>
              Zurücksetzen
            </button>
          </div>
        </form>
      </section>

      {/* === Liste & Pflege (angelehnt an /admin/mitarbeiter) === */}
      <section className="rounded-xl border overflow-hidden">
        <div className="px-4 py-3 border-b flex flex-wrap gap-3 items-end">
          <div className="font-semibold">Mitarbeiter · Liste</div>
          <div className="ml-auto flex items-center gap-2">
            <input
              className="border rounded px-2 py-1 text-sm"
              placeholder="Suchen (Name/Nachname)…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button className="border rounded px-3 py-1 text-sm" onClick={load} disabled={loading}>
              {loading ? "Aktualisiere…" : "Aktualisieren"}
            </button>
          </div>
        </div>

        {err && <div className="p-4 text-sm text-red-700">Fehler: {err}</div>}
        {!err && loading && <div className="p-4 text-sm">Lade…</div>}
        {!err && !loading && filtered.length === 0 && (
          <div className="p-4 text-sm opacity-70">Keine Einträge.</div>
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
                        title={m.last_seen ? `zuletzt vor ${fmtRel(m.last_seen)}` : "—"}
                        className={`inline-block w-3 h-3 rounded-full ${m.online ? "bg-green-500" : "bg-gray-300"}`}
                      />
                    </td>
                    {/* Name */}
                    <td className="px-3 py-2">{m.name ?? "—"}</td>
                    <td className="px-3 py-2">{m.nachname ?? "—"}</td>
                    {/* PIN zeigen/ändern */}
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
                    {/* Aktiv/Inaktiv */}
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
                          Öffnen
                        </Link>
                        <Link className="underline" href={`/admin/mitarbeiter_edit?id=${m.id}`}>
                          Bearbeiten
                        </Link>
                        <button
                          className="border rounded px-2 py-1 text-xs text-red-700"
                          onClick={() => deleteMit(m.id)}
                        >
                          Löschen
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