import { z } from "zod";

const teamId = z.int().positive().nullable();

export const updateSettingsSchema = z
  .object({
    // MFA for users and viewers. Tenant admins always need it
    mfaPolicy: z.enum(["optional", "required"]),
    // Who gets reminders (null = every active user who can see records)
    employeeTeamId: teamId,
    companyTeamId: teamId,
  })
  .partial()
  .strict();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
