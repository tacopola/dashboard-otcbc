import { eq } from "drizzle-orm";
import { db } from "../../db";
import { employees } from "../../db/schema";
import type { EmployeeType } from "./employee.schema";

type NewEmployee = typeof employees.$inferInsert;

// The projects / sites each employee is deployed to.
const withProjects = {
  projectLinks: {
    columns: {},
    with: { project: { columns: { id: true, code: true, name: true } } },
  },
} as const;

export function list(filter: { type?: EmployeeType } = {}) {
  return db.query.employees.findMany({
    where: filter.type ? eq(employees.employeeType, filter.type) : undefined,
    with: withProjects,
    orderBy: employees.id,
  });
}

/** One employee with their sites — for the profile page. */
export function findWithProjects(id: number) {
  return db.query.employees.findFirst({ where: eq(employees.id, id), with: withProjects });
}

export async function findById(id: number) {
  const [row] = await db.select().from(employees).where(eq(employees.id, id));
  return row;
}

/** One INSERT for all rows: either every row is created or none is. */
export function createMany(values: NewEmployee[]) {
  return db.insert(employees).values(values).returning({ id: employees.id });
}

export async function create(values: NewEmployee) {
  const [row] = await db.insert(employees).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewEmployee>) {
  const [row] = await db.update(employees).set(values).where(eq(employees.id, id)).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(employees)
    .where(eq(employees.id, id))
    .returning({ id: employees.id });
  return rows.length > 0;
}
