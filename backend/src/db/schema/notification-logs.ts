import { pgTable, serial, integer, timestamp, date, index, unique } from "drizzle-orm/pg-core";
import { notificationTypeEnum } from "./enums";
import { employeeCertifications } from "./employee-certifications";
import { companyCertificates } from "./company-certificates";
import { equipment } from "./equipment";
import { employees } from "./employees";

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
  (t) => [
    index("notification_log_employee_cert_id_idx").on(t.employeeCertId),
    unique().on(t.employeeCertId, t.notificationType),
  ]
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
  (t) => [
    index("company_notification_log_company_cert_id_idx").on(t.companyCertId),
    unique().on(t.companyCertId, t.notificationType),
  ]
);

// Equipment inspections and work passes are renewed in place (the date is
// updated), so the expiry date is part of the key: a new date starts a fresh
// round of reminders.
export const equipmentNotificationLog = pgTable(
  "equipment_notification_log",
  {
    id: serial("id").primaryKey(),
    equipmentId: integer("equipment_id")
      .notNull()
      .references(() => equipment.id, { onDelete: "cascade" }),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [unique().on(t.equipmentId, t.expiryDate, t.notificationType)]
);

export const workPassNotificationLog = pgTable(
  "work_pass_notification_log",
  {
    id: serial("id").primaryKey(),
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [unique().on(t.employeeId, t.expiryDate, t.notificationType)]
);

export const passportNotificationLog = pgTable(
  "passport_notification_log",
  {
    id: serial("id").primaryKey(),
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    expiryDate: date("expiry_date").notNull(),
    notifiedAt: timestamp("notified_at").notNull().defaultNow(),
    notificationType: notificationTypeEnum("notification_type").notNull(),
  },
  (t) => [unique().on(t.employeeId, t.expiryDate, t.notificationType)]
);
