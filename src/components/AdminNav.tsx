// src/components/AdminNav.tsx
import Link from "next/link";

const LINKS: Array<{ href: string; label: string }> = [
  { href: "/admin", label: "Admin" },
  { href: "/admin/mitarbeiter", label: "Mitarbeiter" },
  { href: "/admin/baustellen", label: "Baustellen" },
  { href: "/einsaetze", label: "Einsätze (Admin)" },
  { href: "/naechster", label: "Nächster" },
  { href: "/admin/statistik", label: "Statistik" },
  { href: "/einsaetzeMH", label: "Einsätze (MA)" },
  { href: "/arbeitszeiten", label: "Arbeitszeiten" },

  // NEU:
  { href: "/admin/zeiten_monat", label: "Monatsübersicht" },
  { href: "/admin/zeiten/zeiten", label: "Heute" },
];

export default function AdminNav() {
  return (
    <nav className="flex flex-wrap gap-3 text-sm">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="underline">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

