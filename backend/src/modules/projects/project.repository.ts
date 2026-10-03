import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "../../db";
import { projects } from "../../db/schema";

type NewProject = typeof projects.$inferInsert;

// Must be table-qualified: inside the subqueries a bare "id" would resolve to
// the inner table's own id (employees.id / equipment.id), not the project's.
const projectId = sql.raw(`"projects"."id"`);

/**
 * Projects with site-level numbers: who is deployed there, how many of them
 * have an expired certificate or work pass, and the equipment on site.
 */
export function listWithStats() {
  return db
    .select({
      project: projects,
      headcount: sql<number>`(
        select count(*) from employees e where e.project_id = ${projectId}
      )::int`,
      nonCompliantCount: sql<number>`(
        select count(*) from employees e
        where e.project_id = ${projectId}
          and (
            e.work_pass_expiry < current_date
            or exists (
              select 1 from employee_certifications ec
              where ec.employee_id = e.id and ec.expiry_date < current_date
            )
          )
      )::int`,
      equipmentCount: sql<number>`(
        select count(*) from equipment q where q.project_id = ${projectId}
      )::int`,
      equipmentOverdueCount: sql<number>`(
        select count(*) from equipment q
        where q.project_id = ${projectId} and q.next_inspection_date < current_date
      )::int`,
    })
    .from(projects)
    .orderBy(projects.code);
}

export async function findById(id: number) {
  const [row] = await db.select().from(projects).where(eq(projects.id, id));
  return row;
}

export function listCodes() {
  return db.select({ id: projects.id, code: projects.code }).from(projects);
}

export async function codeTaken(code: string, exceptId?: number) {
  const [row] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(
      exceptId ? and(eq(projects.code, code), ne(projects.id, exceptId)) : eq(projects.code, code)
    );
  return Boolean(row);
}

export async function create(values: NewProject) {
  const [row] = await db.insert(projects).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewProject>) {
  const [row] = await db.update(projects).set(values).where(eq(projects.id, id)).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
  return rows.length > 0;
}
