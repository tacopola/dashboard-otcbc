import { z } from "zod";
import { optionalIsoDate, optionalText } from "../../lib/validation";

export const employeeTypeSchema = z.enum(["office_staff", "worker"]);

export const workPassTypeSchema = z.enum(["work_permit", "s_pass", "employment_pass", "local"]);

// employeeType has a DB-level default (for the migration backfill on existing
// rows), but every *new* employee must explicitly pick office_staff or worker.
export const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(255),
  department: optionalText(),
  email: optionalText().pipe(z.email().max(255).nullable()),
  employeeType: employeeTypeSchema,
  // Blank = citizen/PR, no work pass.
  workPassType: z
    .preprocess((v) => (v === "" ? null : v), workPassTypeSchema.nullish())
    .transform((v) => v ?? null),
  nricFin: optionalText(20),
  finExpiry: optionalIsoDate,
  workPassNumber: optionalText(50),
  workPassExpiry: optionalIsoDate,
  passportNumber: optionalText(50),
  passportNationality: optionalText(100),
  passportIssueDate: optionalIsoDate,
  passportExpiry: optionalIsoDate,
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

/** A spreadsheet row. Sites are assigned in Projects & sites, never by import. */
export const importEmployeeSchema = createEmployeeSchema;

export type ImportEmployeeRow = z.infer<typeof importEmployeeSchema>;

export const listEmployeesQuerySchema = z.object({
  type: employeeTypeSchema.optional(),
});

export type EmployeeType = z.infer<typeof employeeTypeSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
