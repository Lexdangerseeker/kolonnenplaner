import React from "react";
import dynamic from "next/dynamic";

type EinsaetzeClientProps = {
  /** Schaltet Admin-spezifische Ansicht/Features ein (optional) */
  adminView?: boolean;
};

const EinsaetzeClient = dynamic<EinsaetzeClientProps>(
  () => import("../components/EinsaetzeClient").then((m) => m.default ?? m),
  {
    ssr: false,
    loading: () => <main className="p-6">Lade Einsätze…</main>,
  },
);

export default function EinsaetzePage() {
  // Übergibt das Flag typisiert:
  return <EinsaetzeClient adminView />;
}

// optional: kleiner Sanity-Check
export function __einsaetze_import_sanity__() {
  const t = typeof EinsaetzeClient;
  return t === "function" || t === "object";
}
