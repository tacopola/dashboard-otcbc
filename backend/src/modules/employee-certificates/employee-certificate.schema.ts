import { z } from "zod";
import { isoDate, optionalPositiveInt } from "../../lib/validation";
import { employeeTypeSchema } from "../employees/employee.schema";

// Sent as multipart/form-data (it carries the certificate file), so numbers
// arrive as strings. expiryDate and status are never client-supplied — they're
// computed from the certification type's validity period.
export const createEmployeeCertificateSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  certificationId: z.coerce.number().int().positive(),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

/** A spreadsheet row: the employee and certification type are given by name. */
export const importEmployeeCertificateSchema = z.object({
  employee: z.string().trim().min(1),
  certification: z.string().trim().min(1),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

export type ImportEmployeeCertificateRow = z.infer<typeof importEmployeeCertificateSchema>;

export const listEmployeeCertificatesQuerySchema = z.object({
  employeeType: employeeTypeSchema.optional(),
  employeeId: z.coerce.number().int().positive().optional(),
});

export type CreateEmployeeCertificateInput = z.infer<typeof createEmployeeCertificateSchema>;
