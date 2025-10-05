// src/components/AdminNav.tsx
import Link from "next/link";

const LINKS: Array<{ href: string; label: string }> = [
  { href: "/admin", label: "Admin" },
  { href: "/admin/mitarbeiter", label: "Mitarbeiter" },
  { href: "/admin/baustellen", label: "Baustellen" },
  { href: "/einsaetze", label: "EinsÃ¤tze (Admin)" },
  { href: "/admin/baustellen_winterdienst", label: "Winterdienst" },
  { href: "/naechster", label: "NÃ¤chster" },
  { href: "/admin/statistik", label: "Statistik" },
  { href: "/einsaetzeMH", label: "EinsÃ¤tze (MA)" },
  { href: "/arbeitszeiten", label: "Arbeitszeiten" },

  // NEU:
  { href: "/admin/zeiten_monat", label: "MonatsÃ¼bersicht" },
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


