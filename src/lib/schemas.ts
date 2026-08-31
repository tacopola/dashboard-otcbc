import { z } from "zod";
import { createInsertSchema } from "drizzle-zod";
import {
  users,
  employees,
  certifications,
  employeeCertifications,
  companyCertificates,
} from "@/db/schema";

// --- Auth ---
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

// --- Users (admin/hr login accounts) ---
export const insertUserSchema = createInsertSchema(users, {
  email: z.string().email(),
}).omit({ id: true, passwordHash: true, createdAt: true });

export const createUserSchema = insertUserSchema.extend({
  password: z.string().min(8),
});

export const updateUserSchema = insertUserSchema.partial().extend({
  password: z.string().min(8).optional(),
});

// --- Employees (tracked people, no login of their own) ---
// employeeType has a DB-level default (for the migration backfill on
// existing rows), which would otherwise make drizzle-zod treat it as
// optional — re-declared here so every *new* employee must explicitly pick
// office_staff or worker.
export const insertEmployeeSchema = createInsertSchema(employees, {
  email: z.string().email().optional(),
})
  .omit({ id: true, createdAt: true })
  .extend({ employeeType: z.enum(["office_staff", "worker"]) });

export const updateEmployeeSchema = insertEmployeeSchema.partial();

// --- Certifications (types, e.g. "OSHA 30", "AWS Certified") ---
export const insertCertificationSchema = createInsertSchema(certifications).omit({
  id: true,
});

export const updateCertificationSchema = insertCertificationSchema.partial();

// --- Employee <-> Certification records ---
// expiryDate is never client-supplied — it's computed server-side from the
// certification type's validityMonths at create/renewal time. fileUrl is
// always derived from the uploaded file, never from the JSON/form body.
export const insertEmployeeCertificationSchema = createInsertSchema(
  employeeCertifications
).omit({ id: true, createdAt: true, status: true, expiryDate: true, fileUrl: true });

// Renewal updates may never reassign which employee/certification-type a
// record belongs to — only the issue date and validity override change.
export const updateEmployeeCertificationSchema = insertEmployeeCertificationSchema
  .omit({ employeeId: true, certificationId: true })
  .partial();

// --- Company-wide certificates (no employee) ---
export const insertCompanyCertificateSchema = createInsertSchema(
  companyCertificates
).omit({ id: true, createdAt: true, status: true, expiryDate: true, fileUrl: true });

export const updateCompanyCertificateSchema = insertCompanyCertificateSchema
  .omit({ certificationId: true })
  .partial();

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type InsertEmployeeInput = z.infer<typeof insertEmployeeSchema>;
export type InsertCertificationInput = z.infer<typeof insertCertificationSchema>;
export type InsertEmployeeCertificationInput = z.infer<
  typeof insertEmployeeCertificationSchema
>;
