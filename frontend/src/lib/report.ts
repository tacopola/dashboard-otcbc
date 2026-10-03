/** A spreadsheet column: header text and how to read the cell from a row. */
export interface ReportColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  /** In characters; defaults to fit the header. */
  width?: number;
}

/** One worksheet, already turned into plain cells. */
export interface ReportSheet {
  name: string;
  widths: number[];
  data: (string | number | null)[][];
}

export function sheet<T>(name: string, rows: T[], columns: ReportColumn<T>[]): ReportSheet {
  return {
    name,
    widths: columns.map((c) => c.width ?? Math.max(12, c.header.length + 2)),
    data: [
      columns.map((c) => c.header),
      ...rows.map((row) => columns.map((c) => c.value(row) ?? null)),
    ],
  };
}

// Excel sheet names: max 31 chars, none of \ / ? * [ ] :
const sheetName = (name: string) => name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31);

const fileSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Builds an .xlsx workbook in the browser and downloads it as "<name>-<date>.xlsx". */
export async function downloadReport(name: string, sheets: ReportSheet[]) {
  // Loaded on demand: the spreadsheet writer is only needed when someone downloads.
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const date = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(
    sheets.map((s) => ({
      sheet: sheetName(s.name),
      data: s.data.map((row, i) =>
        i === 0 ? row.map((value) => ({ value: value ?? "", fontWeight: "bold" as const })) : row
      ),
      columns: s.widths.map((width) => ({ width })),
      stickyRowsCount: 1,
    }))
  ).toFile(`${fileSlug(name)}-${date}.xlsx`);
}

/** "Yes"/"No" for boolean-ish report cells. */
export const yesNo = (value: unknown) => (value ? "Yes" : "No");
