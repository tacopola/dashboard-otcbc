import { daysUntil } from "../../lib/cert-expiry";
import * as userRepository from "../users/user.repository";
import { sendEmail } from "./email.client";
import { htmlFor, subjectFor, textFor } from "./email-template";
import * as notificationRepository from "./notification.repository";

export type NotificationTier = "30_day" | "14_day" | "7_day" | "expired";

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
 * missed the exact day it fell on. Callers dedupe against the notification
 * log so a tier is still only ever sent once per record.
 */
export function tiersDueForDays(days: number): NotificationTier[] {
  return TIER_THRESHOLDS.filter((t) => days <= t.maxDays).map((t) => t.tier);
}

interface DueNotification {
  certId: number;
  tier: NotificationTier;
  certName: string;
  expiryDate: string;
  // The employee's name, or null for a company-wide certificate.
  holderName: string | null;
}

function dueNotifications<T extends { id: number; expiryDate: string; certName: string }>(
  rows: T[],
  holderName: (row: T) => string | null
): DueNotification[] {
  return rows.flatMap((row) =>
    tiersDueForDays(daysUntil(row.expiryDate)).map((tier) => ({
      certId: row.id,
      tier,
      certName: row.certName,
      expiryDate: row.expiryDate,
      holderName: holderName(row),
    }))
  );
}

/** Drops any (record, tier) that has already been logged as sent. */
function notYetSent(due: DueNotification[], sent: { certId: number; tier: string }[]) {
  const sentKeys = new Set(sent.map((s) => `${s.certId}:${s.tier}`));
  return due.filter((d) => !sentKeys.has(`${d.certId}:${d.tier}`));
}

// Recipients are every admin/hr login account — never the tracked employee
// (no login of their own).
async function sendToAll(recipients: string[], n: DueNotification) {
  const subject = subjectFor(n.tier, n.certName, n.holderName);
  const text = textFor(n.tier, n.certName, n.expiryDate, n.holderName);
  const html = htmlFor(n.tier, n.certName, n.expiryDate, n.holderName);

  for (const to of recipients) {
    try {
      await sendEmail({ to, subject, text, html });
    } catch (err) {
      // One bad/rejected recipient shouldn't stop the rest of the batch,
      // or prevent this milestone from being logged for everyone else.
      console.error(`[notification] failed to email ${to}:`, err);
    }
  }
}

/**
 * Scans employee and company certificates, finds ones that have reached a
 * 30/14/7-day or expiry milestone, and emails every admin/hr account —
 * skipping any tier already logged for that record.
 */
export async function runExpiryNotificationScan() {
  const [employeeRows, companyRows, recipientRows] = await Promise.all([
    notificationRepository.listEmployeeCertificatesForScan(),
    notificationRepository.listCompanyCertificatesForScan(),
    userRepository.listEmails(),
  ]);
  const scanned = employeeRows.length + companyRows.length;
  const recipients = recipientRows.map((r) => r.email);

  const dueEmployee = dueNotifications(employeeRows, (r) => r.employeeName);
  const dueCompany = dueNotifications(companyRows, () => null);
  if (recipients.length === 0 || (dueEmployee.length === 0 && dueCompany.length === 0)) {
    return { scanned, sent: 0 };
  }

  const uniqueIds = (due: DueNotification[]) => [...new Set(due.map((d) => d.certId))];
  const [sentEmployee, sentCompany] = await Promise.all([
    notificationRepository.listSentForEmployeeCertificates(uniqueIds(dueEmployee)),
    notificationRepository.listSentForCompanyCertificates(uniqueIds(dueCompany)),
  ]);

  let sent = 0;
  for (const n of notYetSent(dueEmployee, sentEmployee)) {
    await sendToAll(recipients, n);
    await notificationRepository.logEmployeeNotification(n.certId, n.tier);
    sent++;
  }
  for (const n of notYetSent(dueCompany, sentCompany)) {
    await sendToAll(recipients, n);
    await notificationRepository.logCompanyNotification(n.certId, n.tier);
    sent++;
  }

  return { scanned, sent };
}

/** The daily job: persist today's statuses, then send any due reminders. */
export async function runDailyExpiryCheck() {
  await notificationRepository.refreshAllStatuses();
  return runExpiryNotificationScan();
}
