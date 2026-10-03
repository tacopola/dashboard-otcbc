// Expiry rules shared by employee certificates, company certificates and the
// notification scan. Dates are "YYYY-MM-DD" strings (Postgres `date` columns)
// and all arithmetic is done in UTC so results don't shift with the server TZ.

export type CertStatus = "valid" | "expiring_soon" | "expired";

/** A record is "expiring soon" within this many days of its expiry date. */
export const EXPIRING_SOON_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days between today and the given date (negative if the date is in the past). */
export function daysUntil(dateStr: string, now = new Date()): number {
  const target = new Date(dateStr + "T00:00:00Z").getTime();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / DAY_MS);
}

export function computeStatus(expiryDateStr: string, now = new Date()): CertStatus {
  const days = daysUntil(expiryDateStr, now);
  if (days < 0) return "expired";
  if (days <= EXPIRING_SOON_DAYS) return "expiring_soon";
  return "valid";
}

/** Expiry date for a cert record, derived from its type's validity period. */
export function computeExpiryDate(issueDateStr: string, validityMonths: number): string {
  const d = new Date(issueDateStr + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + validityMonths);
  return d.toISOString().slice(0, 10);
}
