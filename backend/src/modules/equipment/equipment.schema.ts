import { z } from "zod";
import { isoDate, optionalId, optionalIsoDate, optionalText } from "../../lib/validation";

export const equipmentCategorySchema = z.enum([
  "lifting",
  "earthmoving",
  "vehicle",
  "scaffolding",
  "power_tool",
  "other",
]);

// Sent as multipart/form-data (it can carry the inspection certificate).
export const createEquipmentSchema = z.object({
  name: z.string().trim().min(1).max(255),
  category: equipmentCategorySchema,
  identifier: optionalText(100),
  projectId: optionalId,
  lastInspectionDate: optionalIsoDate,
  nextInspectionDate: isoDate,
  notes: optionalText(2000),
});

export const updateEquipmentSchema = createEquipmentSchema.partial();

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;
export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
