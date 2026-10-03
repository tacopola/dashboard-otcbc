import { z } from "zod";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** The main app (admin/HR) and the IT portal have separate sign-in pages. */
export type Portal = "staff" | "it";
