// src/lib/xlsxExport.ts
// Kleiner Helper zum Exportieren von JSON-Daten als .xlsx.
// Nutzt dynamischen Import, damit kein Ärger mit SSR/Build entsteht.

export type ExportColumn = { key: string; header?: string };

type ExportOpts = {
  filename?: string;
  sheetName?: string;
  columns?: ExportColumn[];
};

export async function exportJsonToXlsx(
  rows: any[],
  opts?: ExportOpts,
): Promise<void> {
  if (!Array.isArray(rows)) rows = [];
  if (typeof window === "undefined") {
    console.warn("exportJsonToXlsx: läuft nur im Browser.");
    return;
  }

  const { filename = "export.xlsx", sheetName = "Daten", columns } = opts || {};

  // dynamisch laden, damit SSR nicht versucht, sheetjs zu importieren
  const mod = await import("xlsx");
  const XLSX: any = (mod as any).default ?? (mod as any);

  // Optional: Spaltenauswahl + Header-Labels anwenden
  let data: any[] = rows;
  if (columns && columns.length) {
    data = rows.map((r) => {
      const out: Record<string, any> = {};
      for (const c of columns) {
        const label = c.header ?? c.key;
        out[label] = r?.[c.key];
      }
      return out;
    });
  }

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);

  const arrayBuf: ArrayBuffer = XLSX.write(wb, {
    type: "array",
    bookType: "xlsx",
  });

  const blob = new Blob([arrayBuf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = sanitizeFilename(filename);
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 0);
}

function sanitizeFilename(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, "_");
}
