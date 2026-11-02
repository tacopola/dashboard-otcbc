import { z } from "zod";

export const updateSettingsSchema = z
  .object({ mfaPolicy: z.enum(["optional", "required"]) })
  .partial()
  .strict();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
