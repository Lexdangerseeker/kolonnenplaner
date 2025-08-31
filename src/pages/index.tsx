// src/pages/index.tsx
import Link from "next/link";

export default function Home() {
  return (
    <main className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Kolonnenplaner</h1>
      <nav className="flex gap-3 text-sm">
        <Link href="/admin">Admin</Link>
        <Link href="/einsaetze">Alle Einsätze</Link>
        <Link href="/einsaetzeMA">Einsätze (MA)</Link>
        <Link href="/baustellen">Baustellen</Link>
        <Link href="/kolonne">Kolonnen</Link>
        <Link href="/naechster">Nächster</Link>
      </nav>
      <p className="text-sm opacity-70">
        Willkommen! Wähle eine Seite aus dem Menü.
      </p>
    </main>
  );
}
