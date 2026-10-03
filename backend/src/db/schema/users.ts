import { pgTable, serial, text, varchar, timestamp } from "drizzle-orm/pg-core";
import { roleEnum } from "./enums";

// Login accounts — admin/hr staff only. Tracked employees never log in.
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
