import { eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { employeeCertifications, employees } from "../../db/schema";
import type { EmployeeType } from "../employees/employee.schema";

type NewEmployeeCertificate = typeof employeeCertifications.$inferInsert;

/** Records with their certification type, optionally only for one kind of employee. */
export function listWithCertification(filter: { employeeType?: EmployeeType } = {}) {
  const { employeeType } = filter;
  return db.query.employeeCertifications.findMany({
    where: employeeType
      ? inArray(
          employeeCertifications.employeeId,
          db
            .select({ id: employees.id })
            .from(employees)
            .where(eq(employees.employeeType, employeeType))
        )
      : undefined,
    with: { certification: true },
    orderBy: employeeCertifications.id,
  });
}

export async function findById(id: number) {
  const [row] = await db
    .select()
    .from(employeeCertifications)
    .where(eq(employeeCertifications.id, id));
  return row;
}

export async function create(values: NewEmployeeCertificate) {
  const [row] = await db.insert(employeeCertifications).values(values).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(employeeCertifications)
    .where(eq(employeeCertifications.id, id))
    .returning({ id: employeeCertifications.id });
  return rows.length > 0;
}
