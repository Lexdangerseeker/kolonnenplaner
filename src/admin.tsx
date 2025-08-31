// src/pages/admin.tsx
import Link from "next/link";

export default function AdminHome() {
  return (
    <main className="p-6 max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold">Admin</h1>
      <p>Wähle einen Bereich:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li><Link href="/admin/mitarbeiter">Mitarbeiter verwalten</Link></li>
        <li><Link href="/admin/baustellen">Baustellen verwalten</Link></li>
        <li><Link href="/admin/zeiten">Baustellen-Zeiten (Auswertung)</Link></li>
      </ul>
    </main>
  );
}
