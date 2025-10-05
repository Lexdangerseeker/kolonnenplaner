// src/pages/index.tsx
import Link from "next/link";

export default function Home() {
  return (
    <main className="p-6 space-y-4">
      <h1 className="text-2xl font-bold">Kolonnenplaner</h1>

      {/* Sicht nur für Mitarbeitende (bewusst schlank gehalten) */}
      <nav className="flex gap-3 text-sm">
        <Link href="/einsaetzeMH" className="underline">
          Einsätze (MA)
        </Link>
        <Link href="/arbeitszeiten" className="underline">
          Arbeitszeiten
        </Link>
      </nav>

      <p className="text-sm opacity-70">
        Für die Admin-Oberfläche bitte direkt auf{" "}
        <code className="px-1 py-0.5 bg-black/5 rounded">/admin</code> gehen.
      </p>
    </main>
  );
}
