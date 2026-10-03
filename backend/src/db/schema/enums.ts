import { pgEnum } from "drizzle-orm/pg-core";

// admin/hr use the main app; it uses the separate IT portal (user management).
export const roleEnum = pgEnum("role", ["admin", "hr", "it"]);

export const employeeTypeEnum = pgEnum("employee_type", ["office_staff", "worker"]);

export const certStatusEnum = pgEnum("cert_status", ["valid", "expiring_soon", "expired"]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "30_day",
  "14_day",
  "7_day",
  "expired",
]);

// Singapore work passes held by foreign employees. "local" = Singapore
// citizen / PR: needs no pass, so no number or expiry. Null = not recorded yet.
export const workPassTypeEnum = pgEnum("work_pass_type", [
  "work_permit",
  "s_pass",
  "employment_pass",
  "local",
]);

export const projectStatusEnum = pgEnum("project_status", ["active", "on_hold", "completed"]);

export const equipmentCategoryEnum = pgEnum("equipment_category", [
  "lifting",
  "earthmoving",
  "vehicle",
  "scaffolding",
  "power_tool",
  "other",
]);

// Procurement is split by trade, as on a construction project.
export const procurementCategoryEnum = pgEnum("procurement_category", [
  "architectural",
  "structural",
  "mechanical",
  "electrical",
]);

export const procurementStatusEnum = pgEnum("procurement_status", [
  "requested",
  "approved",
  "ordered",
  "delivered",
  "cancelled",
]);
