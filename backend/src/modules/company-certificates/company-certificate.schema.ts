import { z } from "zod";
import { isoDate, optionalPositiveInt } from "../../lib/validation";

// Sent as multipart/form-data (it carries the certificate file). expiryDate
// and status are computed server-side, never client-supplied.
export const createCompanyCertificateSchema = z.object({
  certificationId: z.coerce.number().int().positive(),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});

export type CreateCompanyCertificateInput = z.infer<typeof createCompanyCertificateSchema>;
