import { env } from "../../config/env";
import { daysUntil } from "../../lib/cert-expiry";
import { canAccess, KIND_DEPARTMENT } from "../../lib/departments";
import type { Role } from "../../lib/session";
import * as userRepository from "../users/user.repository";
import { sendEmail } from "./email.client";
import { htmlFor, subjectFor, textFor, type ReminderItem } from "./email-template";
import * as notificationRepository from "./notification.repository";

export type NotificationTier = "30_day" | "14_day" | "7_day" | "expired";

export const WORK_PASS_LABELS = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "Employment Pass",
  local: "Local (SG citizen / PR)",
} as const;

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
 * logs so a tier is still only ever sent once per record (and expiry date).
 */
export function tiersDueForDays(days: number): NotificationTier[] {
  return TIER_THRESHOLDS.filter((t) => days <= t.maxDays).map((t) => t.tier);
}

/** One kind of thing that gets reminders, and how to dedupe/log it. */
interface ReminderSource {
  rows: (ReminderItem & { id: number })[];
  // Certificate records never change their expiry date, so their logs key on
  // (record, tier). Equipment and work passes are renewed in place, so theirs
  // also key on the expiry date — a renewal starts a fresh round of reminders.
  keyedByExpiry: boolean;
  listSent: (ids: number[]) => Promise<{ id: number; tier: string; expiryDate?: string }[]>;
  log: (id: number, expiryDate: string, tier: NotificationTier) => Promise<void>;
}

const sentKey = (id: number, tier: string, expiryDate?: string) =>
  expiryDate ? `${id}:${expiryDate}:${tier}` : `${id}:${tier}`;

async function loadSources(): Promise<ReminderSource[]> {
  const [employeeCerts, companyCerts, equipmentRows, workPasses, passports] = await Promise.all([
    notificationRepository.listEmployeeCertificatesForScan(),
    notificationRepository.listCompanyCertificatesForScan(),
    notificationRepository.listEquipmentForScan(),
    notificationRepository.listWorkPassesForScan(),
    notificationRepository.listPassportsForScan(),
  ]);
  return [
    {
      rows: employeeCerts.map((r) => ({ ...r, kind: "certification" as const })),
      keyedByExpiry: false,
      listSent: notificationRepository.listSentForEmployeeCertificates,
      log: (id, _expiry, tier) => notificationRepository.logEmployeeCertificate(id, tier),
    },
    {
      rows: companyCerts.map((r) => ({ ...r, kind: "certification" as const, holderName: null })),
      keyedByExpiry: false,
      listSent: notificationRepository.listSentForCompanyCertificates,
      log: (id, _expiry, tier) => notificationRepository.logCompanyCertificate(id, tier),
    },
    {
      rows: equipmentRows.map((r) => ({
        id: r.id,
        expiryDate: r.expiryDate,
        kind: "inspection" as const,
        name: r.identifier ? `${r.name} (${r.identifier})` : r.name,
        holderName: null,
      })),
      keyedByExpiry: true,
      listSent: notificationRepository.listSentForEquipment,
      log: notificationRepository.logEquipment,
    },
    {
      rows: workPasses.map((r) => ({
        id: r.id,
        expiryDate: r.expiryDate,
        kind: "work_pass" as const,
        name: r.workPassType ? WORK_PASS_LABELS[r.workPassType] : "Work pass",
        holderName: r.holderName,
      })),
      keyedByExpiry: true,
      listSent: notificationRepository.listSentForWorkPasses,
      log: notificationRepository.logWorkPass,
    },
    {
      rows: passports.map((r) => ({
        id: r.id,
        expiryDate: r.expiryDate,
        kind: "passport" as const,
        name: "Passport",
        holderName: r.holderName,
      })),
      keyedByExpiry: true,
      listSent: notificationRepository.listSentForPassports,
      log: notificationRepository.logPassport,
    },
  ];
}

// Recipients are every active admin/HR account — never the tracked employee
// (no login of their own) and never IT.
/** Emails every recipient; returns how many were actually accepted by the mail service. */
async function sendToAll(recipients: string[], tier: NotificationTier, item: ReminderItem) {
  const subject = subjectFor(tier, item);
  const text = textFor(tier, item);
  const html = htmlFor(tier, item);

  let delivered = 0;
  for (const to of recipients) {
    try {
      await sendEmail({ to, subject, text, html });
      delivered++;
    } catch (err) {
      // One bad/rejected recipient shouldn't stop the rest of the batch.
      console.error(`[notification] failed to email ${to}:`, err);
    }
  }
  return delivered;
}

/**
 * Finds employee/company certificates, equipment inspections and work passes
 * that have reached a 30/14/7-day or expiry milestone, and emails every
 * admin/HR account — skipping any tier already sent for that record.
 */
export async function runExpiryNotificationScan() {
  const [sources, recipientRows] = await Promise.all([
    loadSources(),
    userRepository.listReminderRecipients(),
  ]);
  const recipients = recipientRows.map((r) => r.email);
  const scanned = sources.reduce((n, s) => n + s.rows.length, 0);
  let sent = 0;
  if (recipients.length === 0) return { scanned, sent };
  if (!env.RESEND_API_KEY) {
    // Without a key every send fails; skip so nothing is marked as sent.
    console.warn("[notification] RESEND_API_KEY is not set — reminder emails skipped.");
    return { scanned, sent };
  }

  for (const source of sources) {
    const due = source.rows.flatMap((row) =>
      tiersDueForDays(daysUntil(row.expiryDate)).map((tier) => ({ row, tier }))
    );
    if (due.length === 0) continue;

    const alreadySent = await source.listSent([...new Set(due.map((d) => d.row.id))]);
    const sentKeys = new Set(alreadySent.map((s) => sentKey(s.id, s.tier, s.expiryDate)));
    for (const { row, tier } of due) {
      const key = sentKey(row.id, tier, source.keyedByExpiry ? row.expiryDate : undefined);
      if (sentKeys.has(key)) continue;
      // Only record the milestone once someone actually received it; if the
      // mail service is down, the next scan tries again.
      if ((await sendToAll(recipients, tier, row)) === 0) continue;
      await source.log(row.id, row.expiryDate, tier);
      sentKeys.add(key);
      sent++;
    }
  }

  return { scanned, sent };
}

/** The daily job: persist today's statuses, then send any due reminders. */
export async function runDailyExpiryCheck() {
  await notificationRepository.refreshAllStatuses();
  return runExpiryNotificationScan();
}

export type ReminderLogKind =
  | "employee_certificate"
  | "company_certificate"
  | "equipment_inspection"
  | "work_pass"
  | "passport";

/** Most recent reminders sent, newest first, for departments the role can access. */
export async function listRecentlySent(role: Role, limit = 200) {
  const r = await notificationRepository.listRecentlySent(limit);
  const entries = [
    ...r.employeeCerts.map((e) => ({ ...e, kind: "employee_certificate" as const })),
    ...r.companyCerts.map((e) => ({
      ...e,
      kind: "company_certificate" as const,
      holderName: null,
    })),
    ...r.equipmentRows.map((e) => ({
      ...e,
      kind: "equipment_inspection" as const,
      holderName: null,
    })),
    ...r.workPasses.map(({ workPassType, ...e }) => ({
      ...e,
      kind: "work_pass" as const,
      name: workPassType ? WORK_PASS_LABELS[workPassType] : "Work pass",
    })),
    ...r.passports.map((e) => ({ ...e, kind: "passport" as const, name: "Passport" })),
  ];
  return entries
    .filter((e) => canAccess(role, KIND_DEPARTMENT[e.kind]))
    .sort((a, b) => b.notifiedAt.getTime() - a.notifiedAt.getTime())
    .slice(0, limit);
}
