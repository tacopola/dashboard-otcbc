import {
  pgTable,
  serial,
  text,
  varchar,
  timestamp,
  boolean,
  bigint,
  integer,
} from "drizzle-orm/pg-core";
import { roleEnum, userStatusEnum } from "./enums";

// Login accounts. Their role is in user_roles
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  // Argon2id (bcrypt for accounts that haven't signed in since; rehashed on sign-in).
  // NULL while invited
  passwordHash: text("password_hash"),
  // The old role. Replaced by user_roles + team_members; not read any more,
  // dropped in a later release
  role: roleEnum("role"),
  // Replaced by status. Not read any more; dropped in a later release
  active: boolean("active").notNull().default(true),
  // Suspended users can't sign in but keep their history
  status: userStatusEnum("status").notNull().default("active"),
  lastLoginAt: timestamp("last_login_at"),
  // TOTP secret, encrypted with MFA_ENCRYPTION_KEY (lib/totp.ts). Set but not
  // enabled while the user is part-way through setup
  totpSecret: text("totp_secret"),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  // Last accepted TOTP time step: the same code can't be used twice
  mfaLastStep: bigint("mfa_last_step", { mode: "number" }),
  // Lockout after repeated failed sign-ins (password or MFA code)
  failedLoginCount: integer("failed_login_count").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
