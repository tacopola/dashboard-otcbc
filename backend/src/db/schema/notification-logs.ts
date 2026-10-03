import { pgTable, serial, integer, timestamp, index } from "drizzle-orm/pg-core";
import { notificationTypeEnum } from "./enums";
import { employeeCertifications } from "./employee-certifications";
import { companyCertificates } from "./company-certificates";

// One row per (record, tier) email that has gone out, so each 30/14/7-day or
// expiry reminder is only ever sent once per certificate.
export const notificationLog = pgTable(
  "notification_log",
  {
    id: serial("id").primaryKey(),
    employeeCertId: integer("employee_cert_id")
      .notNull()
      .references(() => employeeCertifications.id, { onDelete: "cascade" }),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [index("notification_log_employee_cert_id_idx").on(t.employeeCertId)],
);

export const companyNotificationLog = pgTable(
  "company_notification_log",
  {
    id: serial("id").primaryKey(),
    companyCertId: integer("company_cert_id")
      .notNull()
      .references(() => companyCertificates.id, { onDelete: "cascade" }),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [index("company_notification_log_company_cert_id_idx").on(t.companyCertId)],
);
