import { pgTable, serial, varchar, date, timestamp } from "drizzle-orm/pg-core";
import { projectStatusEnum } from "./enums";

// Construction projects / sites that workers and equipment are deployed to.
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 50 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  location: varchar("location", { length: 255 }),
  client: varchar("client", { length: 255 }),
  startDate: date("start_date"),
  endDate: date("end_date"),
  status: projectStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
