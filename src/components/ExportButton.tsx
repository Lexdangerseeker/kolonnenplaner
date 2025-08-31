// src/components/ExportButton.tsx
"use client";
import React, { useState } from "react";
import { exportJsonToXlsx } from "../lib/xlsxExport";

type Props = {
  rows: any[];
  filename?: string;
  sheetName?: string;
  columns?: { key: string; header?: string }[];
  className?: string;
  label?: string;
};

export default function ExportButton({
  rows,
  filename = "einsatz-export.xlsx",
  sheetName = "Einsaetze",
  columns,
  className = "",
  label = "Export als Excel",
}: Props) {
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    try {
      setBusy(true);
      await exportJsonToXlsx(rows || [], { filename, sheetName, columns });
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy || !rows || rows.length === 0}
      className={
        className ||
        "border rounded px-3 py-1 text-sm hover:bg-black/5 disabled:opacity-50"
      }
      title={
        rows?.length ? `Exportiert ${rows.length} Zeile(n)` : "Keine Daten"
      }
    >
      {busy ? "Exportiere…" : label}
    </button>
  );
}
