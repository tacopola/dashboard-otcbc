import { z } from "zod";
import { optionalIsoDate, optionalText } from "../../lib/validation";

export const projectStatusSchema = z.enum(["active", "on_hold", "completed"]);

export const createProjectSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(255),
  location: optionalText(),
  client: optionalText(),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
  status: projectStatusSchema.default("active"),
});

export const updateProjectSchema = createProjectSchema.partial();

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
