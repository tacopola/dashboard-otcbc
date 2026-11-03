ALTER TABLE "employee_certifications" ADD COLUMN "replaced_by_id" integer;--> statement-breakpoint
ALTER TABLE "company_certificates" ADD COLUMN "replaced_by_id" integer;--> statement-breakpoint
ALTER TABLE "employee_certifications" ADD CONSTRAINT "employee_certifications_replaced_by_id_employee_certifications_id_fk" FOREIGN KEY ("replaced_by_id") REFERENCES "public"."employee_certifications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_certificates" ADD CONSTRAINT "company_certificates_replaced_by_id_company_certificates_id_fk" FOREIGN KEY ("replaced_by_id") REFERENCES "public"."company_certificates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employee_certifications_replaced_by_id_idx" ON "employee_certifications" USING btree ("replaced_by_id");--> statement-breakpoint
CREATE INDEX "company_certificates_replaced_by_id_idx" ON "company_certificates" USING btree ("replaced_by_id");