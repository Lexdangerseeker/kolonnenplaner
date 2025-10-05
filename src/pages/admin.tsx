// src/pages/admin.tsx
import AdminNav from "../components/AdminNav";
import Link from "next/link";

function Card({ title, href, desc }: { title: string; href: string; desc?: string }) {
  return (
    <Link href={href} className="block rounded-xl border p-4 hover:bg-black/5 transition">
      <div className="font-semibold">{title}</div>
      {desc ? <div className="text-xs opacity-70 mt-1">{desc}</div> : null}
    </Link>
  );
}

export default function AdminHome() {
  return (
    <main className="p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin</h1>
        <AdminNav />
      </div>

      <p className="text-sm opacity-70">Dieser Bereich ist durch Basic Auth geschützt.</p>

      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Card title="Mitarbeiter verwalten" href="/admin/mitarbeiter" />
        <Card title="Stammdaten" href="/admin/stammdaten" desc="Anlegen & Pflege" />
        <Card title="Baustellen verwalten" href="/admin/baustellen" />
        <Card title="Bautechnik-Baustellen" href="/admin/baustellen?typ=bautechnik" desc="Filter: Bautechnik" />
        <Card title="Einsätze (Admin)" href="/einsaetze" desc="Planung & Pflege" />
        <Card title="Nächster" href="/naechster" desc="Nächste Durchgänge pro Baustelle" />
        <Card title="Statistik" href="/admin/statistik" desc="Filter, Summen, Export" />
        <Card title="Einsätze (MA)" href="/einsaetzeMH" desc="Mitarbeiteransicht" />
        <Card title="Arbeitszeiten" href="/arbeitszeiten" desc="Erfassung (MA)" />
        <Card title="Monatsübersicht" href="/admin/zeiten_monat" desc="Summen pro Monat" />
        <Card title="Heute" href="/admin/zeiten" desc="Heutige Zeiten" />
        <Card title="Start" href="/" desc="Public Startseite" />
      </section>
    {/** SWITCHBAR: Schnellwechsel **/}
<nav className="mt-4">
  <div className="flex flex-wrap gap-2 text-sm">
    <Link className="border rounded px-3 py-1" href="/arbeitszeiten">Arbeitszeiten</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeMH">Einsätze MH</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeWD">Einsätze WD</Link>
    <Link className="border rounded px-3 py-1" href="/einsaetzeBaut">Einsätze Baut</Link>
    <Link className="border rounded px-3 py-1" href="/admin/baustellen_winterdienst">Baustellen Winterdienst</Link>
  </div>
</nav>
</main>
  );
}



