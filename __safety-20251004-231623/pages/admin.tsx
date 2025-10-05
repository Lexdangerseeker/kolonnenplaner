// src/pages/admin.tsx
import AdminNav from "../components/AdminNav";
import Link from "next/link";

function Card({ title, href, desc }: { title: string; href: string; desc?: string }) {
  return (
    <Link
      href={href}
      className="block rounded-xl border p-4 hover:bg-black/5 transition"
    >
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

      <p className="text-sm opacity-70">
        Dieser Bereich ist durch Basic&nbsp;Auth geschützt.
      </p>

      <section className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <Card title="Mitarbeiter verwalten" href="/admin/mitarbeiter" />
        <Card title="Baustellen verwalten" href="/admin/baustellen" />
        <Card title="Einsätze (Admin)" href="/einsaetze" desc="Planung & Pflege" />
        <Card title="Nächster" href="/naechster" desc="Nächste Durchgänge pro Baustelle" />
        <Card title="Statistik" href="/admin/statistik" desc="Filter, Summen, Export" />
        <Card title="Einsätze (MA)" href="/einsaetzeMH" desc="Mitarbeiteransicht" />
        <Card title="Arbeitszeiten" href="/arbeitszeiten" desc="Erfassung (MA)" />
        <Card title="Start" href="/" desc="Public Startseite" />
      </section>
    </main>
  );
}
