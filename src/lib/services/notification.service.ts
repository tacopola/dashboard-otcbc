import { eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import {
  employeeCertifications,
  employees,
  certifications,
  notificationLog,
  companyCertificates,
  companyNotificationLog,
  users,
} from "@/db/schema";
import { daysUntil, tiersDueForDays, type NotificationTier } from "./expiry-check.service";
import { subjectFor, textFor, htmlFor } from "./emailTemplate";

// Sent over Resend's HTTPS API rather than SMTP — cloud providers commonly
// block outbound SMTP ports (25/465/587) by default on new droplets, but
// plain HTTPS on 443 is never restricted.
async function sendEmail(params: { to: string; subject: string; text: string; html: string }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend API error ${res.status}: ${await res.text()}`);
  }
}

// Recipients are every admin/hr login account — never the tracked employee
// (no login of their own) and never anyone else for a company-wide cert.
async function sendAndLog(params: {
  recipients: string[];
  tier: NotificationTier;
  certName: string;
  expiryDate: string;
  holderName: string | null;
  logInsert: () => Promise<unknown>;
}) {
  const { recipients, tier, certName, expiryDate, holderName, logInsert } = params;
  const subject = subjectFor(tier, certName, holderName);
  const text = textFor(tier, certName, expiryDate, holderName);
  const html = htmlFor(tier, certName, expiryDate, holderName);

  for (const to of recipients) {
    try {
      await sendEmail({ to, subject, text, html });
    } catch (err) {
      // One bad/rejected recipient shouldn't stop the rest of the batch,
      // or prevent this milestone from being logged for everyone else.
      console.error(`[notification] failed to email ${to}:`, err);
    }
  }

  await logInsert();
}

/**
 * Scans employee_certifications and company_certificates, finds ones hitting
 * a 30/14/7-day or expiry milestone today, and emails every admin/hr account
 * — skipping any tier already logged for that record.
 */
export async function runExpiryNotificationScan() {
  const [employeeRows, companyRows, recipientRows] = await Promise.all([
    db
      .select({
        id: employeeCertifications.id,
        expiryDate: employeeCertifications.expiryDate,
        employeeName: employees.name,
        certName: certifications.name,
      })
      .from(employeeCertifications)
      .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
      .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id)),
    db
      .select({
        id: companyCertificates.id,
        expiryDate: companyCertificates.expiryDate,
        certName: certifications.name,
      })
      .from(companyCertificates)
      .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id)),
    db.select({ email: users.email }).from(users),
  ]);

  const recipients = recipientRows.map((r) => r.email);

  const dueEmployee = employeeRows.flatMap((row) =>
    tiersDueForDays(daysUntil(row.expiryDate)).map((tier) => ({ ...row, tier }))
  );
  const dueCompany = companyRows.flatMap((row) =>
    tiersDueForDays(daysUntil(row.expiryDate)).map((tier) => ({ ...row, tier }))
  );

  if (dueEmployee.length === 0 && dueCompany.length === 0) {
    return { scanned: employeeRows.length + companyRows.length, sent: 0 };
  }

  const [alreadySentEmployee, alreadySentCompany] = await Promise.all([
    dueEmployee.length === 0
      ? []
      : db
          .select({
            employeeCertId: notificationLog.employeeCertId,
            notificationType: notificationLog.notificationType,
          })
          .from(notificationLog)
          .where(inArray(notificationLog.employeeCertId, [...new Set(dueEmployee.map((d) => d.id))])),
    dueCompany.length === 0
      ? []
      : db
          .select({
            companyCertId: companyNotificationLog.companyCertId,
            notificationType: companyNotificationLog.notificationType,
          })
          .from(companyNotificationLog)
          .where(inArray(companyNotificationLog.companyCertId, [...new Set(dueCompany.map((d) => d.id))])),
  ]);

  const sentEmployeeKeys = new Set(
    alreadySentEmployee.map((r) => `${r.employeeCertId}:${r.notificationType}`)
  );
  const sentCompanyKeys = new Set(
    alreadySentCompany.map((r) => `${r.companyCertId}:${r.notificationType}`)
  );

  let sent = 0;

  for (const item of dueEmployee) {
    const key = `${item.id}:${item.tier}`;
    if (sentEmployeeKeys.has(key) || recipients.length === 0) continue;

    await sendAndLog({
      recipients,
      tier: item.tier,
      certName: item.certName,
      expiryDate: item.expiryDate,
      holderName: item.employeeName,
      logInsert: () =>
        db.insert(notificationLog).values({ employeeCertId: item.id, notificationType: item.tier }),
    });
    sentEmployeeKeys.add(key);
    sent++;
  }

  for (const item of dueCompany) {
    const key = `${item.id}:${item.tier}`;
    if (sentCompanyKeys.has(key) || recipients.length === 0) continue;

    await sendAndLog({
      recipients,
      tier: item.tier,
      certName: item.certName,
      expiryDate: item.expiryDate,
      holderName: null,
      logInsert: () =>
        db
          .insert(companyNotificationLog)
          .values({ companyCertId: item.id, notificationType: item.tier }),
    });
    sentCompanyKeys.add(key);
    sent++;
  }

  return { scanned: employeeRows.length + companyRows.length, sent };
}
