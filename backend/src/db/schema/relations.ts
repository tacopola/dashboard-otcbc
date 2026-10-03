import { relations } from "drizzle-orm";
import { employees } from "./employees";
import { certifications } from "./certifications";
import { employeeCertifications } from "./employee-certifications";
import { companyCertificates } from "./company-certificates";
import { notificationLog, companyNotificationLog } from "./notification-logs";

// Kept in one file (rather than next to each table) so the table files never
// import each other in a cycle. Used for `db.query.*.findMany({ with: ... })`.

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
  }),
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
