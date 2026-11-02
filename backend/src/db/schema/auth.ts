import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { teams } from "./access";
import { authTokenPurposeEnum, mfaPolicyEnum } from "./enums";
import { users } from "./users";

// Table and column names match Certiva's, minus tenant_id, so the data moves over as tenant #1

// App-wide settings: exactly one row (id 1). Certiva keeps these in tenant_settings
export const appSettings = pgTable(
  "app_settings",
  {
    id: smallint("id").primaryKey().default(1),
    // Whether users and viewers must use MFA. Tenant admins always must
    mfaPolicy: mfaPolicyEnum("mfa_policy").notNull().default("optional"),
    // Who gets reminders (NULL = every active user who can see records).
    // Employee team: employee certificates, work passes, passports.
    // Company team: company certificates, equipment inspections
    employeeTeamId: integer("employee_team_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    companyTeamId: integer("company_team_id").references(() => teams.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [check("app_settings_single_row", sql`${t.id} = 1`)]
);

// Signed-in browsers. The cookie holds a random token; only its SHA-256 is stored.
// Deleting the row signs that browser out
export const sessions = pgTable(
  "sessions",
  {
    idHash: text("id_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Password accepted, MFA code still to come: can only reach the MFA endpoints
    mfaPending: boolean("mfa_pending").notNull().default(false),
    mfaAttempts: integer("mfa_attempts").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 255 }),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)]
);

// Single-use links: password reset and invites. Only the token's SHA-256 is stored
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: authTokenPurposeEnum("purpose").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("auth_tokens_user_id_idx").on(t.userId)]
);

// One-time MFA recovery codes, stored as SHA-256
export const mfaRecoveryCodes = pgTable(
  "mfa_recovery_codes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("mfa_recovery_codes_user_id_idx").on(t.userId)]
);
