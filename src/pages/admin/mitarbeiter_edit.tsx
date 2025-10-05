import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import AdminNav from "@/components/AdminNav";

export default function MitarbeiterEditPage() {
  const router = useRouter();
  const [id, setId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [form, setForm] = useState<any>({
    name: "", nachname: "", aktiv: true, pin: "",
    mitarbeiternr: "", steuer_id: "", email: "",
    tel: "", mobil: "",
    strasse: "", hausnummer: "", plz: "", ort: "",
    notiz: "",
    geburtsdatum: "",                 // YYYY-MM-DD
    fuehrerschein_klassen: "",        // z.B. "B, BE, C1E"
    iban: "", bic: "",
    notfall_name: "", notfall_tel: "", notfall_beziehung: ""
  });

  const [docs, setDocs] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);

  // ID sauber aus der URL holen (SSR-sicher)
  useEffect(() => {
    if (typeof router.query.id === "string") setId(router.query.id);
    else if (Array.isArray(router.query.id)) setId(router.query.id[0] ?? "");
  }, [router.query.id]);

  async function load() {
    if (!id) return;
    setLoading(true); setErr(null);
    try {
      const r = await fetch(`/api/admin/mitarbeiter/detail?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const js = await r.json();
      if (!r.ok) throw new Error(js?.error || "Konnte Mitarbeiter nicht laden");
      const m = js.item || {};

      setForm({
        name: m.name ?? "",
        nachname: m.nachname ?? "",
        aktiv: !!m.aktiv,
        pin: m.pin ?? "",
        mitarbeiternr: m.mitarbeiternr ?? "",
        steuer_id: m.steuer_id ?? "",
        email: m.email ?? "",
        tel: m.tel ?? "",
        mobil: m.mobil ?? "",
        strasse: m.strasse ?? "",
        hausnummer: m.hausnummer ?? "",
        plz: m.plz ?? "",
        ort: m.ort ?? "",
        notiz: m.notiz ?? "",
        geburtsdatum: m.geburtsdatum ?? "",
        fuehrerschein_klassen: m.fuehrerschein_klassen ?? "",
        iban: m.iban ?? "",
        bic: m.bic ?? "",
        notfall_name: m.notfall_name ?? "",
        notfall_tel: m.notfall_tel ?? "",
        notfall_beziehung: m.notfall_beziehung ?? ""
      });

      const rd = await fetch(`/api/admin/mitarbeiter/docs/list?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const dj = await rd.json();
      setDocs(Array.isArray(dj.items) ? dj.items : []);
    } catch (e:any) {
      setErr(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (id) load(); }, [id]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/admin/mitarbeiter/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...form })
      });
      const js = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(js?.error || "Speichern fehlgeschlagen");
      setMsg("Gespeichert.");
      await load();
    } catch (e:any) {
      setErr(e?.message || String(e));
    }
  }

  async function removeMitarbeiter() {
    if (!confirm("Diesen Mitarbeiter wirklich lÃ¶schen?")) return;
    setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/admin/mitarbeiter/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const js = await r.json().catch(()=> ({}));
      if (!r.ok) throw new Error(js?.error || "LÃ¶schen fehlgeschlagen");
      router.push("/admin/mitarbeiter");
    } catch (e:any) {
      setErr(e?.message || String(e));
    }
  }

  async function uploadPdf() {
    if (!file || !id) return;
    setErr(null); setMsg(null);
    try {
      const up = await fetch("/api/admin/mitarbeiter/docs/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mitarbeiter_id: id, filename: file.name })
      });
      const uj = await up.json();
      if (!up.ok) throw new Error(uj?.error || "Konnte Upload-URL nicht holen");

      const put = await fetch(uj.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/pdf" },
        body: file
      });
      if (!put.ok) throw new Error("Upload fehlgeschlagen");

      const reg = await fetch("/api/admin/mitarbeiter/docs/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mitarbeiter_id: id,
          name: file.name,
          path: uj.path,
          size_bytes: file.size,
          content_type: file.type || "application/pdf"
        })
      });
      const rj = await reg.json();
      if (!reg.ok) throw new Error(rj?.error || "Registrierung fehlgeschlagen");
      setMsg("Dokument hochgeladen.");
      setFile(null);
      await load();
    } catch (e:any) {
      setErr(e?.message || String(e));
    }
  }

  async function deleteDoc(doc_id: string) {
    if (!confirm("Dokument lÃ¶schen?")) return;
    setErr(null); setMsg(null);
    try {
      const r = await fetch("/api/admin/mitarbeiter/docs/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc_id })
      });
      const js = await r.json().catch(()=> ({}));
      if (!r.ok) throw new Error(js?.error || "LÃ¶schen fehlgeschlagen");
      setMsg("Dokument gelÃ¶scht.");
      await load();
    } catch (e:any) {
      setErr(e?.message || String(e));
    }
  }

  return (
    <main className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Mitarbeiter bearbeiten</h1>
        <AdminNav />
      </div>

      <div className="text-sm">
        <Link href="/admin/mitarbeiter" className="underline">â† ZurÃ¼ck zur Liste</Link>
      </div>

      {loading && <div>Ladeâ€¦</div>}
      {err && <div className="p-2 border rounded bg-red-50 text-sm">{err}</div>}
      {msg && <div className="p-2 border rounded bg-green-50 text-sm">{msg}</div>}

      {!loading && !err && (
        <>
          <form onSubmit={save} className="grid md:grid-cols-3 gap-3 border rounded-xl p-4">
            {/* Basis */}
            <label className="grid gap-1">
              <span className="text-sm">Name (Vorname Nachname)</span>
              <input className="border rounded px-2 py-1" value={form.name}
                onChange={e=>setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm">Nachname (Login)</span>
              <input className="border rounded px-2 py-1" value={form.nachname}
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
              <span className="text-sm">PIN (4â€“6 stellig)</span>
              <input className="border rounded px-2 py-1" value={form.pin}
                onChange={e=>setForm({ ...form, pin: e.target.value.replace(/\D/g,"").slice(0,6) })} />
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
              <span className="text-sm">StraÃŸe</span>
              <input className="border rounded px-2 py-1" value={form.strasse}
                onChange={e=>setForm({ ...form, strasse: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm">Hausnummer</span>
              <input className="border rounded px-2 py-1" value={form.hausnummer}
                onChange={e=>setForm({ ...form, hausnummer: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm">PLZ</span>
              <input className="border rounded px-2 py-1" value={form.plz}
                onChange={e=>setForm({ ...form, plz: e.target.value })} />
            </label>
            <label className="grid gap-1 md:col-span-2">
              <span className="text-sm">Ort</span>
              <input className="border rounded px-2 py-1" value={form.ort}
                onChange={e=>setForm({ ...form, ort: e.target.value })} />
            </label>

            {/* PersÃ¶nlich */}
            <label className="grid gap-1">
              <span className="text-sm">Geburtsdatum</span>
              <input className="border rounded px-2 py-1" type="date" value={form.geburtsdatum || ""}
                onChange={e=>setForm({ ...form, geburtsdatum: e.target.value })} />
            </label>
            <label className="grid gap-1 md:col-span-2">
              <span className="text-sm">FÃ¼hrerschein-Klassen</span>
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

            {/* Notfallkontakt */}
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
              <input className="border rounded px-2 py-1" placeholder="z. B. Ehepartner, Vater, â€¦" value={form.notfall_beziehung}
                onChange={e=>setForm({ ...form, notfall_beziehung: e.target.value })} />
            </label>

            {/* Notiz */}
            <label className="grid gap-1 md:col-span-3">
              <span className="text-sm">Notiz</span>
              <textarea className="border rounded px-2 py-1" rows={3} value={form.notiz || ""}
                onChange={e=>setForm({ ...form, notiz: e.target.value })} />
            </label>

            <div className="md:col-span-3 flex gap-2">
              <button className="border rounded px-3 py-1" type="submit">Speichern</button>
              <button className="border rounded px-3 py-1 text-red-700" type="button" onClick={removeMitarbeiter}>
                LÃ¶schen
              </button>
            </div>
          </form>

          {/* Dokumente */}
          <section className="border rounded-xl p-4">
            <h2 className="font-semibold mb-3">Dokumente (PDF)</h2>
            <div className="flex gap-2 items-center mb-3">
              <input type="file" accept="application/pdf" onChange={e=>setFile(e.target.files?.[0] ?? null)} />
              <button className="border rounded px-3 py-1" disabled={!file} onClick={uploadPdf}>
                Hochladen
              </button>
            </div>

            {!docs.length ? (
              <div className="text-sm opacity-70">Keine Dokumente vorhanden.</div>
            ) : (
              <ul className="divide-y rounded border bg-white">
                {docs.map((d:any) => (
                  <li key={d.id} className="p-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{d.name}</div>
                      <div className="opacity-70">
                        {new Date(d.uploaded_at).toLocaleString()} Â· {(d.size_bytes ?? 0).toLocaleString()} Bytes
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {d.downloadUrl && (
                        <a className="underline" href={d.downloadUrl} target="_blank" rel="noreferrer">Download</a>
                      )}
                      <button className="border rounded px-3 py-1 text-red-700" onClick={()=>deleteDoc(d.id)}>
                        LÃ¶schen
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

