import { pgTable, serial, text, varchar, timestamp, boolean } from "drizzle-orm/pg-core";
import { roleEnum } from "./enums";

// Login accounts — admin/hr staff and IT. Tracked employees never log in.
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  // Deactivated accounts keep their history but can no longer sign in.
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at"),
  // Two-factor sign-in (required for IT). The secret is stored encrypted (lib/totp.ts).
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
