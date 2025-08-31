// src/pages/admin/mitarbeiter.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "../../lib/supabaseBrowser";

const T = {
  box: "rounded-xl border p-4",
  lbl: "text-sm font-medium",
  inp: "border rounded px-2 py-1",
  btn: "border rounded px-3 py-1 hover:bg-black/5",
};

type K = any;
type M = {
  id: string;
  name: string | null;
  vorname: string;
  nachname: string | null;
  kolonne_id: string | null;
  user_id: string | null;
  pin_plain: string | null;
  active: boolean;
};

function MitarbeiterForm({
  kolonnen,
  onCreated,
}: {
  kolonnen: K[];
  onCreated?: () => void;
}) {
  const [vorname, setVorname] = useState("");
  const [nachname, setNachname] = useState("");
  const [kolonneId, setKolonneId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!kolonneId && kolonnen?.[0]?.id) setKolonneId(kolonnen[0].id);
  }, [kolonnen, kolonneId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!vorname.trim()) return alert("Vorname ist Pflicht.");
    if (!/^\d{4}$/.test(pin)) return alert("PIN muss 4-stellig sein.");
    setBusy(true);
    try {
      const resp = await fetch("/api/admin/mitarbeiter/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vorname: vorname.trim(),
          nachname: nachname.trim(),
          kolonne_id: kolonneId || null,
          pin,
        }),
      });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Fehler beim Anlegen.");
      setVorname("");
      setNachname("");
      setPin("");
      onCreated?.();
    } catch (e: any) {
      alert(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-2 items-end flex-wrap">
      <label className="grid gap-1">
        <span className={T.lbl}>Vorname*</span>
        <input className={T.inp} value={vorname} onChange={(e) => setVorname(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className={T.lbl}>Nachname</span>
        <input className={T.inp} value={nachname} onChange={(e) => setNachname(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className={T.lbl}>Kolonne</span>
        <select className={T.inp} value={kolonneId} onChange={(e) => setKolonneId(e.target.value)}>
          <option value="">– keine –</option>
          {kolonnen.map((k: any) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span className={T.lbl}>PIN (4-stellig)</span>
        <input
          className={T.inp + " tracking-widest"}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
          placeholder="••••"
          inputMode="numeric"
        />
      </label>
      <button className={T.btn} type="submit" disabled={busy}>
        {busy ? "Speichere…" : "Mitarbeiter anlegen"}
      </button>
    </form>
  );
}

function MitarbeiterList({
  items,
  kolonnen,
  online,
  onReload,
  setMsg,
}: {
  items: M[];
  kolonnen: K[];
  online: any[];
  onReload: () => Promise<void> | void;
  setMsg: (s: string | null) => void;
}) {
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, any>>({});

  function isOnline(m: M) {
    return online.some(
      (o) =>
        (o.user_id && m.user_id && o.user_id === m.user_id) ||
        (!m.user_id && o.name && o.name === (m.name || `${m.vorname} ${m.nachname ?? ""}`.trim())),
    );
  }

  function startEdit(m: M) {
    setEditId(m.id);
    setDraft({
      id: m.id,
      name: m.name ?? "",
      vorname: m.vorname ?? "",
      nachname: m.nachname ?? "",
      kolonne_id: m.kolonne_id ?? "",
      active: !!m.active,
      pin: "", // leer = PIN unverändert
    });
  }
  function cancel() {
    setEditId(null);
    setDraft({});
  }

  async function save() {
    if (!editId) return;
    try {
      const body: any = {
        id: editId,
        vorname: draft.vorname,
        nachname: draft.nachname || null,
        name: draft.name || `${draft.vorname} ${draft.nachname ?? ""}`.trim(),
        kolonne_id: draft.kolonne_id || null,
        active: !!draft.active,
      };
      if (draft.pin && /^\d{4}$/.test(draft.pin)) body.pin = draft.pin;

      const resp = await fetch("/api/admin/mitarbeiter/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Update fehlgeschlagen.");
      setMsg("Mitarbeiter gespeichert.");
      setEditId(null);
      setDraft({});
      await onReload();
    } catch (e: any) {
      setMsg(e?.message || String(e));
    }
  }

  async function remove(id: string) {
    if (!confirm("Mitarbeiter wirklich löschen?")) return;
    try {
      const resp = await fetch("/api/admin/mitarbeiter/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const js = await resp.json();
      if (!resp.ok) throw new Error(js?.error || "Löschen fehlgeschlagen.");
      setMsg("Mitarbeiter gelöscht.");
      await onReload();
    } catch (e: any) {
      setMsg(e?.message || String(e));
    }
  }

  if (!items?.length) {
    return <div className="text-sm opacity-70">Noch keine Mitarbeiter vorhanden.</div>;
  }

  return (
    <ul className="divide-y">
      {items.map((m) => {
        const editing = editId === m.id;
        const dot = isOnline(m) ? "bg-green-500" : "bg-red-500";
        const kName = kolonnen.find((k: any) => k.id === m.kolonne_id)?.name;

        if (!editing) {
          return (
            <li
              key={m.id}
              className="py-2 flex flex-col md:flex-row md:items-center md:justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${dot}`} />
                <span className="font-medium">
                  {m.vorname} {m.nachname || m.name}
                </span>
                {kName ? <span className="opacity-70 text-sm">· Kolonne {kName}</span> : null}
                {m.active === false ? (
                  <span className="ml-2 text-xs px-2 py-0.5 border rounded">inaktiv</span>
                ) : null}
              </div>

              <div className="flex-1 md:text-right text-xs opacity-80">
                PIN: <code>{m.pin_plain ?? "—"}</code>
                {m.pin_plain ? (
                  <button
                    className="ml-2 underline"
                    onClick={() => navigator.clipboard?.writeText(m.pin_plain!)}
                    title="In die Zwischenablage kopieren"
                    type="button"
                  >
                    kopieren
                  </button>
                ) : null}
              </div>

              <div className="flex gap-2">
                <button className={T.btn} onClick={() => startEdit(m)}>
                  Bearbeiten
                </button>
                <button className={T.btn + " text-red-600"} onClick={() => remove(m.id)}>
                  Löschen
                </button>
              </div>
            </li>
          );
        }

        return (
          <li key={m.id} className="py-2 space-y-2">
            <div className="grid md:grid-cols-3 gap-2">
              <label className="grid gap-1">
                <span className="text-sm opacity-70">Name (Anzeige)</span>
                <input
                  className={T.inp}
                  value={draft.name || ""}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-sm opacity-70">Vorname</span>
                <input
                  className={T.inp}
                  value={draft.vorname || ""}
                  onChange={(e) => setDraft({ ...draft, vorname: e.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-sm opacity-70">Nachname</span>
                <input
                  className={T.inp}
                  value={draft.nachname || ""}
                  onChange={(e) => setDraft({ ...draft, nachname: e.target.value })}
                />
              </label>

              <label className="grid gap-1">
                <span className="text-sm opacity-70">Kolonne</span>
                <select
                  className={T.inp}
                  value={draft.kolonne_id || ""}
                  onChange={(e) => setDraft({ ...draft, kolonne_id: e.target.value })}
                >
                  <option value="">– keine –</option>
                  {kolonnen.map((k: any) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1">
                <span className="text-sm opacity-70">Status</span>
                <select
                  className={T.inp}
                  value={draft.active ? "1" : "0"}
                  onChange={(e) => setDraft({ ...draft, active: e.target.value === "1" })}
                >
                  <option value="1">aktiv</option>
                  <option value="0">inaktiv</option>
                </select>
              </label>

              <label className="grid gap-1">
                <span className="text-sm opacity-70">Neuer PIN (optional)</span>
                <input
                  className={T.inp + " tracking-widest"}
                  value={draft.pin || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })
                  }
                  placeholder="••••"
                  inputMode="numeric"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button className={T.btn} onClick={save}>
                Speichern
              </button>
              <button className={T.btn} onClick={cancel}>
                Abbrechen
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function AdminMitarbeiterPage() {
  const sb = useMemo(() => supabase(), []);
  const [msg, setMsg] = useState<string | null>(null);
  const [kolonnen, setKolonnen] = useState<K[]>([]);
  const [items, setItems] = useState<M[]>([]);
  const [online, setOnline] = useState<any[]>([]);

  async function loadAll() {
    const [k, m] = await Promise.all([
      sb.from("kolonne").select("id, name").order("name"),
      sb.from("mitarbeiter").select("id, name, vorname, nachname, kolonne_id, user_id, pin_plain, active").order("vorname"),
    ]);
    if (!k.error) setKolonnen(k.data || []);
    if (!m.error) setItems((m.data || []) as any);
  }

  useEffect(() => {
    loadAll();
  }, []);

  // Presence nur lesen (grün/rot)
  useEffect(() => {
    const key = "admin-" + Math.random().toString(36).slice(2, 10);
    const ch = sb.channel("presence:ma", { config: { presence: { key } } });

    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState() as Record<string, any[]>;
      const list: any[] = [];
      Object.values(state).forEach((arr) => arr.forEach((meta) => list.push(meta)));
      setOnline(
        list.map((m) => ({
          name: m.name ?? "Unbekannt",
          user_id: m.user_id ?? null,
          kolonne_id: m.kolonne_id ?? null,
          at: m.at ?? null,
        })),
      );
    });

    ch.subscribe();

    // kleines Lebenszeichen senden (optional)
    const tick = setInterval(() => ch.track({ at: new Date().toISOString(), role: "admin" }), 25_000);

    return () => {
      clearInterval(tick);
      sb.removeChannel(ch);
    };
  }, [sb]);

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin · Mitarbeiter</h1>
        <nav className="text-sm flex gap-3 opacity-80">
          <Link href="/admin">Admin</Link>
          <Link href="/admin/baustellen">Baustellen</Link>
          <Link href="/einsaetzeMA">Einsätze MA</Link>
        </nav>
      </div>

      {msg && <div className="text-sm p-2 rounded border bg-yellow-50">{msg}</div>}

      <section className={T.box}>
        <h2 className="font-semibold mb-3">Mitarbeiter anlegen</h2>
        <MitarbeiterForm
          kolonnen={kolonnen}
          onCreated={async () => {
            setMsg("Mitarbeiter angelegt.");
            await loadAll();
          }}
        />
      </section>

      <section className={T.box}>
        <h2 className="font-semibold mb-3">Mitarbeiter · Liste</h2>
        <MitarbeiterList
          items={items}
          kolonnen={kolonnen}
          online={online}
          onReload={loadAll}
          setMsg={setMsg}
        />
      </section>
    </main>
  );
}
