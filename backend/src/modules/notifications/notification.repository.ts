import { eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db";
import {
  certifications,
  companyCertificates,
  companyNotificationLog,
  employeeCertifications,
  employees,
  notificationLog,
} from "../../db/schema";
import type { NotificationTier } from "./notification.service";

const STATUS_CASE = sql`
  case
    when expiry_date < current_date then 'expired'
    when expiry_date <= current_date + interval '30 days' then 'expiring_soon'
    else 'valid'
  end::cert_status
`;

/**
 * Recomputes and persists `status` on every employee_certifications and
 * company_certificates row, in a single statement each.
 */
export async function refreshAllStatuses() {
  await db.execute(sql`update employee_certifications set status = ${STATUS_CASE}`);
  await db.execute(sql`update company_certificates set status = ${STATUS_CASE}`);
}

export function listEmployeeCertificatesForScan() {
  return db
    .select({
      id: employeeCertifications.id,
      expiryDate: employeeCertifications.expiryDate,
      employeeName: employees.name,
      certName: certifications.name,
    })
    .from(employeeCertifications)
    .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
    .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id));
}

export function listCompanyCertificatesForScan() {
  return db
    .select({
      id: companyCertificates.id,
      expiryDate: companyCertificates.expiryDate,
      certName: certifications.name,
    })
    .from(companyCertificates)
    .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id));
}

export async function listSentForEmployeeCertificates(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({ certId: notificationLog.employeeCertId, tier: notificationLog.notificationType })
    .from(notificationLog)
    .where(inArray(notificationLog.employeeCertId, ids));
}

export async function listSentForCompanyCertificates(ids: number[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      certId: companyNotificationLog.companyCertId,
      tier: companyNotificationLog.notificationType,
    })
    .from(companyNotificationLog)
    .where(inArray(companyNotificationLog.companyCertId, ids));
}

export async function logEmployeeNotification(employeeCertId: number, tier: NotificationTier) {
  await db.insert(notificationLog).values({ employeeCertId, notificationType: tier });
}

export async function logCompanyNotification(companyCertId: number, tier: NotificationTier) {
  await db.insert(companyNotificationLog).values({ companyCertId, notificationType: tier });
}
