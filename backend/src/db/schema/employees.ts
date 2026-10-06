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
  // "local" for citizens/PRs (no pass); null = not recorded yet.
  workPassType: workPassTypeEnum("work_pass_type"),
  // NRIC (citizen / PR, no expiry) or FIN (foreigners, expires with their card).
  nricFin: varchar("nric_fin", { length: 20 }),
  finExpiry: date("fin_expiry"),
  // The work permit / pass itself — shown as "Work permit no." / "Work permit expiry".
  workPassNumber: varchar("work_pass_number", { length: 50 }),
  workPassExpiry: date("work_pass_expiry"),
  // Passport details (HR → Passports). Personal data: HR access only.
  passportNumber: varchar("passport_number", { length: 50 }),
  passportNationality: varchar("passport_nationality", { length: 100 }),
  passportIssueDate: date("passport_issue_date"),
  passportExpiry: date("passport_expiry"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
