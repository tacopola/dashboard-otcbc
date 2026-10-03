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

export const listEmployeeCertificatesQuerySchema = z.object({
  employeeType: employeeTypeSchema.optional(),
});

export type CreateEmployeeCertificateInput = z.infer<typeof createEmployeeCertificateSchema>;
