import { db } from "@/db/client";
import { sql } from "drizzle-orm";

export type CertStatus = "valid" | "expiring_soon" | "expired";
export type NotificationTier = "30_day" | "14_day" | "7_day" | "expired";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days between today and the given date (negative if the date is in the past). */
export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr + "T00:00:00Z").getTime();
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / DAY_MS);
}

export function computeStatus(expiryDateStr: string): CertStatus {
  const days = daysUntil(expiryDateStr);
  if (days < 0) return "expired";
  if (days <= 30) return "expiring_soon";
  return "valid";
}

/** Expiry date for a cert record, derived from its type's validity period. */
export function computeExpiryDate(issueDateStr: string, validityMonths: number): string {
  const d = new Date(issueDateStr + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + validityMonths);
  return d.toISOString().slice(0, 10);
}

const TIER_THRESHOLDS: { tier: NotificationTier; maxDays: number }[] = [
  { tier: "30_day", maxDays: 30 },
  { tier: "14_day", maxDays: 14 },
  { tier: "7_day", maxDays: 7 },
  { tier: "expired", maxDays: 0 },
];

/**
 * Which notification tiers apply for a given number of days-until-expiry.
 * Returns every tier whose threshold has been reached (not just an exact
 * day match), so a tier is still caught the next run even if the cron
 * missed the exact day it fell on. Callers dedupe against notification_log
 * so a tier is still only ever sent once per record.
 */
export function tiersDueForDays(days: number): NotificationTier[] {
  return TIER_THRESHOLDS.filter((t) => days <= t.maxDays).map((t) => t.tier);
}

const STATUS_CASE = sql`
  case
    when expiry_date < current_date then 'expired'
    when expiry_date <= current_date + interval '30 days' then 'expiring_soon'
    else 'valid'
  end::cert_status
`;

/**
 * Recomputes and persists `status` on every employee_certifications and
 * company_certificates row in a single statement each. Run this as part of
 * the daily cron before scanning for notifications.
 */
export async function refreshAllStatuses() {
  await db.execute(sql`update employee_certifications set status = ${STATUS_CASE}`);
  await db.execute(sql`update company_certificates set status = ${STATUS_CASE}`);
}
