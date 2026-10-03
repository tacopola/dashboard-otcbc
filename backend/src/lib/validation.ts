import { z } from "zod";

/** `/:id` route parameter — every table uses serial integer primary keys. */
export const idParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

/**
 * Optional text field from a form: blank/whitespace becomes null so that
 * clearing an input in the UI clears the column, rather than storing "".
 */
export function optionalText(max = 255) {
  return z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
}

/** "YYYY-MM-DD", the format of Postgres `date` columns and `<input type="date">`. */
export const isoDate = z.iso.date();

/**
 * Optional positive integer from a multipart form field, where an unfilled
 * input arrives as "" — treated the same as absent.
 */
export const optionalPositiveInt = z.preprocess(
  (v) => (v === "" || v === null ? undefined : v),
  z.coerce.number().int().positive().optional()
);

/** Optional date from a form: blank becomes null (clears the column). */
export const optionalIsoDate = z.preprocess(
  (v) => (v === "" ? null : v),
  isoDate.nullish().transform((v) => v ?? null)
);

/**
 * Optional reference to another row (e.g. a project). Blank or null clears
 * it; omitted (on an update) leaves it unchanged.
 */
export const optionalId = z.preprocess(
  (v) => (v === "" ? null : v),
  z.coerce
    .number()
    .int()
    .positive()
    .nullish()
    .transform((v) => v ?? null)
);
