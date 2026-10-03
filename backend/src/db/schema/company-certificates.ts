import { pgTable, serial, text, integer, date, timestamp, index } from "drizzle-orm/pg-core";
import { certStatusEnum } from "./enums";
import { certifications } from "./certifications";

// Certificates that belong to the company itself, not any one employee
// (business licenses, insurance, site permits, ISO certifications, etc.) —
// same tracking model as employee_certifications, just with no employee.
export const companyCertificates = pgTable(
  "company_certificates",
  {
    id: serial("id").primaryKey(),
    certificationId: integer("certification_id")
      .notNull()
      .references(() => certifications.id, { onDelete: "cascade" }),
    issueDate: date("issue_date").notNull(),
    expiryDate: date("expiry_date").notNull(),
    customValidityMonths: integer("custom_validity_months"),
    fileUrl: text("file_url"),
    status: certStatusEnum("status").notNull().default("valid"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("company_certificates_certification_id_idx").on(t.certificationId)],
);
