import { z } from "zod";

export const roleSchema = z.enum(["admin", "hr"]);

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.email().max(255),
  role: roleSchema,
  password: z.string().min(8),
});

// Every field optional; an omitted/blank password leaves the current one unchanged.
export const updateUserSchema = createUserSchema.partial().extend({
  password: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().min(8).optional()),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
