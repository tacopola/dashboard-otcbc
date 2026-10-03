import { z } from "zod";
import { optionalText } from "../../lib/validation";

export const employeeTypeSchema = z.enum(["office_staff", "worker"]);

// employeeType has a DB-level default (for the migration backfill on existing
// rows), but every *new* employee must explicitly pick office_staff or worker.
export const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(255),
  department: optionalText(),
  email: optionalText().pipe(z.email().max(255).nullable()),
  employeeType: employeeTypeSchema,
});

export const updateEmployeeSchema = createEmployeeSchema.partial();

export const listEmployeesQuerySchema = z.object({
  type: employeeTypeSchema.optional(),
});

export type EmployeeType = z.infer<typeof employeeTypeSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
