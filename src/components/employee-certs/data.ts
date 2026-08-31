import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { certifications, employees } from "@/db/schema";
import { computeStatus } from "@/lib/services/expiry-check.service";

export async function loadEmployeeCertsData(employeeType: "office_staff" | "worker") {
  const [typeEmployees, certTypes] = await Promise.all([
    db.select().from(employees).where(eq(employees.employeeType, employeeType)),
    db.select().from(certifications),
  ]);

  const empIds = typeEmployees.map((e) => e.id);
  const recordRows =
    empIds.length === 0
      ? []
      : await db.query.employeeCertifications.findMany({
          where: (t, { inArray: inArr }) => inArr(t.employeeId, empIds),
          with: { certification: true },
        });

  const records = recordRows.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));

  return { typeEmployees, certTypes, records };
}
