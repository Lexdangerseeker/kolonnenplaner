// src/lib/xlsxExport.ts
// Kleine Hilfsfunktionen für Client-seitigen XLSX-Export (SheetJS).
// - exportJsonToXlsx: ein einziges Sheet
// - exportMultiSheetToXlsx: mehrere Sheets in einer Datei
//
// Benötigt Dependency: "xlsx"

export type ExportColumn = { key: string; header?: string };
export type ExportOptions = {
  filename?: string;           // Standard: "export.xlsx"
  sheetName?: string;          // Standard: "Daten" (nur für Single-Sheet)
  columns?: ExportColumn[];    // Optional: Spaltenauswahl & Überschriften
};

export type ExportSheet = {
  sheetName: string;           // Blattname (max. 31 Zeichen)
  rows: any[];                 // Daten
  columns?: ExportColumn[];    // Optionales Mapping
};

function getByPath(obj: any, path: string) {
  if (!path || obj == null) return undefined;
  if (!path.includes(".")) return obj?.[path];
  return path.split(".").reduce((acc, k) => (acc == null ? undefined : acc[k]), obj);
}

function safeSheetName(name: string) {
  const cleaned = name.replace(/[\\/?*\[\]:]/g, " ").trim();
  return cleaned.slice(0, 31) || "Daten";
}

function buildSheet(utils: any, rows: any[], columns?: ExportColumn[]) {
  if (!rows || rows.length === 0) {
    const headers = columns?.length ? [columns.map(c => c.header ?? c.key)] : [["Keine Daten"]];
    return utils.aoa_to_sheet(headers);
  }

  if (columns && columns.length) {
    const headers = columns.map((c) => c.header ?? c.key);
    const aoa = [
      headers,
      ...rows.map((r) =>
        columns.map((c) => {
          const v = getByPath(r, c.key);
          if (v instanceof Date) return v.toISOString();
          return v ?? "";
        }),
      ),
    ];
    return utils.aoa_to_sheet(aoa);
  }

  return utils.json_to_sheet(rows);
}

/** Single-Sheet-Export (wie bisher). */
export async function exportJsonToXlsx(rows: any[], opts: ExportOptions = {}) {
  if (typeof window === "undefined") {
    throw new Error("exportJsonToXlsx() kann nur im Browser verwendet werden.");
  }
  const { utils, writeFile } = await import("xlsx");

  const filename = (opts.filename || "export.xlsx").trim() || "export.xlsx";
  const sheetName = safeSheetName(opts.sheetName || "Daten");

  const ws = buildSheet(utils, rows || [], opts.columns);
  const wb = utils.book_new();
  utils.book_append_sheet(wb, ws, sheetName);
  writeFile(wb, filename);
}

/** Multi-Sheet-Export: mehrere Blätter in einer Datei (z. B. Einsätze + Extras). */
export async function exportMultiSheetToXlsx(
  sheets: ExportSheet[],
  filename = "export.xlsx",
) {
  if (typeof window === "undefined") {
    throw new Error("exportMultiSheetToXlsx() kann nur im Browser verwendet werden.");
  }
  const { utils, writeFile } = await import("xlsx");

  const wb = utils.book_new();

  for (const s of sheets) {
    const ws = buildSheet(utils, s.rows || [], s.columns);
    utils.book_append_sheet(wb, ws, safeSheetName(s.sheetName));
  }

  writeFile(wb, (filename.trim() || "export.xlsx"));
}
