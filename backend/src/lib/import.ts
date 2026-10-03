import { z } from "zod";
import { BadRequestError } from "./errors";

/** Body of a bulk import from a spreadsheet: `{ rows: [...] }`. */
export function importBodySchema<T extends z.ZodType>(row: T) {
  return z.object({ rows: z.array(row).min(1).max(2000) });
}

/**
 * Spreadsheet row number for a row index: row 1 is the header, so the first
 * data row is row 2. Matches what the user sees in Excel.
 */
export const sheetRow = (index: number) => index + 2;

/** One error listing every bad row, so the whole file can be fixed in one pass. */
export function rowErrors(errors: string[]): BadRequestError {
  const shown = errors.slice(0, 15).join("; ");
  const more = errors.length > 15 ? `; …and ${errors.length - 15} more` : "";
  return new BadRequestError(`Nothing was imported. ${shown}${more}`);
}
