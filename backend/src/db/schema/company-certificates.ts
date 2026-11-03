import {
  pgTable,
  serial,
  text,
  integer,
  date,
  timestamp,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { certStatusEnum } from "./enums";
import { certifications } from "./certifications";

// Certificates owned by the company (licences, insurance, permits, ISO)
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
    // Set when renewed: the record that replaced this one (kept as history, see
    // employee_certifications.replaced_by_id)
    replacedById: integer("replaced_by_id").references((): AnyPgColumn => companyCertificates.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("company_certificates_certification_id_idx").on(t.certificationId),
    index("company_certificates_replaced_by_id_idx").on(t.replacedById),
  ]
);
