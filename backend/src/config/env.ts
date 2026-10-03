import "dotenv/config";
import { z } from "zod";

// Every environment variable the server reads, validated once at startup so a
// misconfigured deploy fails immediately instead of on the first request.
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL must be set"),

  JWT_SECRET: z.string().min(1, "JWT_SECRET must be set"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  // Secure cookies unless explicitly disabled (local HTTP development).
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v !== "false"),

  APP_URL: z.string().default("http://localhost"),
  UPLOADS_DIR: z.string().default("./uploads"),

  RESEND_API_KEY: z.string().optional(),
  SMTP_FROM: z.string().optional(),

  EXPIRY_CHECK_CRON: z.string().default("0 8 * * *"),
  EXPIRY_CHECK_TZ: z.string().default("Asia/Singapore"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
