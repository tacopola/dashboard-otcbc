import { pgTable, serial, varchar, timestamp, date } from "drizzle-orm/pg-core";
import { employeeTypeEnum, workPassTypeEnum } from "./enums";

// People being tracked for certification compliance — no login of their own.
// The sites they're deployed to are in employee_projects (one person can be
// on several projects at once).
export const employees = pgTable("employees", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  department: varchar("department", { length: 255 }),
  email: varchar("email", { length: 255 }),
  // Existing rows default to "worker" at the DB level so the migration
  // doesn't need a manual backfill — the create-employee API still requires
  // an explicit choice for every new employee (see employee.schema.ts).
  employeeType: employeeTypeEnum("employee_type").notNull().default("worker"),
  // Null for citizens/PRs, who need no work pass.
  workPassType: workPassTypeEnum("work_pass_type"),
  workPassNumber: varchar("work_pass_number", { length: 50 }),
  workPassExpiry: date("work_pass_expiry"),
  // Expiry only — the passport number is personal data we don't need to keep.
  passportExpiry: date("passport_expiry"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
