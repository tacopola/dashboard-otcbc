import { pgEnum } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "hr"]);

export const employeeTypeEnum = pgEnum("employee_type", ["office_staff", "worker"]);

export const certStatusEnum = pgEnum("cert_status", ["valid", "expiring_soon", "expired"]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "30_day",
  "14_day",
  "7_day",
  "expired",
]);
