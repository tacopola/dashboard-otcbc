import { pgTable, serial, varchar, timestamp } from "drizzle-orm/pg-core";
import { employeeTypeEnum } from "./enums";

// People being tracked for certification compliance — no login of their own.
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  department: varchar("department", { length: 255 }),
  email: varchar("email", { length: 255 }),
  // Existing rows default to "worker" at the DB level so the migration
  // doesn't need a manual backfill — the create-employee API still requires
  // an explicit choice for every new employee (see employee.schema.ts).
  employeeType: employeeTypeEnum("employee_type").notNull().default("worker"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
