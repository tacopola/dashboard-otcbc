import { env } from "../../config/env";
import { daysUntil } from "../../lib/cert-expiry";
import { canSeeKind, KIND_DEPARTMENT, type Department } from "../../lib/departments";
import type { Permission } from "../../lib/permissions";
import * as settingsRepository from "../settings/settings.repository";
import * as userRepository from "../users/user.repository";
import { sendEmail } from "./email.client";
import { htmlFor, subjectFor, textFor, type ReminderItem } from "./email-template";
import * as notificationRepository from "./notification.repository";

// Reminder steps. 14_day is no longer sent but stays in old log rows
export type NotificationTier = "60_day" | "30_day" | "7_day" | "expired";

export const WORK_PASS_LABELS = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "E Pass",
  local: "Local (SG citizen / PR)",
} as const;

// Most urgent first
const TIER_THRESHOLDS: { tier: NotificationTier; maxDays: number }[] = [
  { tier: "expired", maxDays: 0 },
  { tier: "7_day", maxDays: 7 },
  { tier: "30_day", maxDays: 30 },
  { tier: "60_day", maxDays: 60 },
];

// The reminder for this many days left: the most urgent step reached, or null.
// Only that one is sent, so a missed run (or a newly added step) never sends
// "expires in 60 days" for something that expires in 5
export function tierDueForDays(days: number): NotificationTier | null {
  return TIER_THRESHOLDS.find((t) => days <= t.maxDays)?.tier ?? null;
}

// A type of item that gets reminders, and how to log them
interface ReminderSource {
  // Decides who is notified (that group's team in the settings)
  department: Department;
  rows: (ReminderItem & { id: number })[];
  // Certificates never change their expiry, so they're logged per tier.
  // Equipment, passes and passports get renewed, so the expiry date is part of the key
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
      department: KIND_DEPARTMENT.employee_certificate,
      rows: employeeCerts.map((r) => ({ ...r, kind: "certification" as const })),
      keyedByExpiry: false,
      listSent: notificationRepository.listSentForEmployeeCertificates,
      log: (id, _expiry, tier) => notificationRepository.logEmployeeCertificate(id, tier),
    },
    {
      department: KIND_DEPARTMENT.company_certificate,
      rows: companyCerts.map((r) => ({ ...r, kind: "certification" as const, holderName: null })),
      keyedByExpiry: false,
      listSent: notificationRepository.listSentForCompanyCertificates,
      log: (id, _expiry, tier) => notificationRepository.logCompanyCertificate(id, tier),
    },
    {
      department: KIND_DEPARTMENT.equipment_inspection,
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
      department: KIND_DEPARTMENT.work_pass,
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
      department: KIND_DEPARTMENT.passport,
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
      // One bad address shouldn't stop the rest
      console.error(`[notification] failed to email ${to}:`, err);
    }
  }
  return delivered;
}

// Who gets each group's reminders: its team from the settings, or everyone who
// can see records when no team is set. Never viewers, even in a team
async function recipientsByDepartment(): Promise<Record<Department, string[]>> {
  const settings = await settingsRepository.get();
  const emails = async (teamId: number | null) =>
    (await userRepository.listReminderRecipients(teamId)).map((r) => r.email);
  const [hr, administrative] = await Promise.all([
    emails(settings.employeeTeamId),
    emails(settings.companyTeamId),
  ]);
  return { hr, administrative };
}

// Finds items at 30/14/7 days or expired and emails the responsible team,
// skipping ones already sent
export async function runExpiryNotificationScan() {
  const [sources, recipients] = await Promise.all([loadSources(), recipientsByDepartment()]);
  const scanned = sources.reduce((n, s) => n + s.rows.length, 0);
  let sent = 0;
  if (!env.RESEND_API_KEY) {
    // No API key, so skip (and don't mark anything as sent)
    console.warn("[notification] RESEND_API_KEY is not set — reminder emails skipped.");
    return { scanned, sent };
  }

  for (const source of sources) {
    const to = recipients[source.department];
    if (to.length === 0) continue;
    const due = source.rows.flatMap((row) => {
      const tier = tierDueForDays(daysUntil(row.expiryDate));
      return tier ? [{ row, tier }] : [];
    });
    if (due.length === 0) continue;

    const alreadySent = await source.listSent([...new Set(due.map((d) => d.row.id))]);
    const sentKeys = new Set(alreadySent.map((s) => sentKey(s.id, s.tier, s.expiryDate)));
    for (const { row, tier } of due) {
      const key = sentKey(row.id, tier, source.keyedByExpiry ? row.expiryDate : undefined);
      if (sentKeys.has(key)) continue;
      // Only log it if an email went out, so it retries next time
      if ((await sendToAll(to, tier, row)) === 0) continue;
      await source.log(row.id, row.expiryDate, tier);
      sentKeys.add(key);
      sent++;
    }
  }

  return { scanned, sent };
}

// Daily job: update statuses, then send reminders
export async function runDailyExpiryCheck() {
  await notificationRepository.refreshAllStatuses();
  return runExpiryNotificationScan();
}

// Latest reminders sent, for the kinds these permissions can see
export async function listRecentlySent(permissions: readonly Permission[], limit = 200) {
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
    .filter((e) => canSeeKind(permissions, e.kind))
    .sort((a, b) => b.notifiedAt.getTime() - a.notifiedAt.getTime())
    .slice(0, limit);
}
