import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  date,
  timestamp,
  pgEnum,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const roleEnum = pgEnum("role", ["admin", "hr"]);

export const employeeTypeEnum = pgEnum("employee_type", ["office_staff", "worker"]);

export const certStatusEnum = pgEnum("cert_status", [
  "valid",
  "expiring_soon",
  "expired",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "30_day",
  "14_day",
  "7_day",
  "expired",
]);

// Login accounts — admin/hr staff only. Tracked employees never log in.
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// People being tracked for certification compliance — no login of their own.
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  department: varchar("department", { length: 255 }),
  email: varchar("email", { length: 255 }),
  // Existing rows default to "worker" at the DB level so the migration
  // doesn't need a manual backfill — the create-employee form still
  // requires an explicit choice for every new employee (see schemas/index.ts).
  employeeType: employeeTypeEnum("employee_type").notNull().default("worker"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const certifications = pgTable("certifications", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  issuingBody: varchar("issuing_body", { length: 255 }),
  validityMonths: integer("validity_months").notNull(),
});

export const employeeCertifications = pgTable("employee_certifications", {
  id: serial("id").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id, { onDelete: "cascade" }),
  certificationId: integer("certification_id")
    .notNull()
    .references(() => certifications.id, { onDelete: "cascade" }),
  issueDate: date("issue_date").notNull(),
  expiryDate: date("expiry_date").notNull(),
  // Overrides the certification type's default validityMonths for this one
  // record — some employees need a non-standard validity period.
  customValidityMonths: integer("custom_validity_months"),
  fileUrl: text("file_url"),
  status: certStatusEnum("status").notNull().default("valid"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Certificates that belong to the company itself, not any one employee
// (business licenses, insurance, site permits, ISO certifications, etc.) —
// same tracking model as employee_certifications, just with no employee.
export const companyCertificates = pgTable("company_certificates", {
  id: serial("id").primaryKey(),
  certificationId: integer("certification_id")
    .notNull()
    .references(() => certifications.id, { onDelete: "cascade" }),
  issueDate: date("issue_date").notNull(),
  expiryDate: date("expiry_date").notNull(),
  customValidityMonths: integer("custom_validity_months"),
  fileUrl: text("file_url"),
  status: certStatusEnum("status").notNull().default("valid"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notificationLog = pgTable("notification_log", {
  id: serial("id").primaryKey(),
  employeeCertId: integer("employee_cert_id")
    .notNull()
    .references(() => employeeCertifications.id, { onDelete: "cascade" }),
  notifiedAt: timestamp("notified_at").notNull().defaultNow(),
  notificationType: notificationTypeEnum("notification_type").notNull(),
});

export const companyNotificationLog = pgTable("company_notification_log", {
  id: serial("id").primaryKey(),
  companyCertId: integer("company_cert_id")
    .notNull()
    .references(() => companyCertificates.id, { onDelete: "cascade" }),
  notifiedAt: timestamp("notified_at").notNull().defaultNow(),
  notificationType: notificationTypeEnum("notification_type").notNull(),
});

// Relations (used for convenient joined queries)
export const employeesRelations = relations(employees, ({ many }) => ({
  certifications: many(employeeCertifications),
}));

export const certificationsRelations = relations(certifications, ({ many }) => ({
  employeeCertifications: many(employeeCertifications),
  companyCertificates: many(companyCertificates),
}));

export const employeeCertificationsRelations = relations(
  employeeCertifications,
  ({ one, many }) => ({
    employee: one(employees, {
      fields: [employeeCertifications.employeeId],
      references: [employees.id],
    }),
    certification: one(certifications, {
      fields: [employeeCertifications.certificationId],
      references: [certifications.id],
    }),
    notifications: many(notificationLog),
  })
);

export const notificationLogRelations = relations(notificationLog, ({ one }) => ({
  employeeCertification: one(employeeCertifications, {
    fields: [notificationLog.employeeCertId],
    references: [employeeCertifications.id],
  }),
}));

export const companyCertificatesRelations = relations(companyCertificates, ({ one, many }) => ({
  certification: one(certifications, {
    fields: [companyCertificates.certificationId],
    references: [certifications.id],
  }),
  notifications: many(companyNotificationLog),
}));

export const companyNotificationLogRelations = relations(companyNotificationLog, ({ one }) => ({
  companyCertificate: one(companyCertificates, {
    fields: [companyNotificationLog.companyCertId],
    references: [companyCertificates.id],
  }),
}));
