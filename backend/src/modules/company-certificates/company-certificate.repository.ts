import { eq } from "drizzle-orm";
import { db } from "../../db";
import { companyCertificates } from "../../db/schema";

type NewCompanyCertificate = typeof companyCertificates.$inferInsert;

export function listWithCertification() {
  return db.query.companyCertificates.findMany({
    with: { certification: true },
    orderBy: companyCertificates.id,
  });
}

export async function findById(id: number) {
  const [row] = await db.select().from(companyCertificates).where(eq(companyCertificates.id, id));
  return row;
}

export async function create(values: NewCompanyCertificate) {
  const [row] = await db.insert(companyCertificates).values(values).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(companyCertificates)
    .where(eq(companyCertificates.id, id))
    .returning({ id: companyCertificates.id });
  return rows.length > 0;
}

// Locks the row, so two renewals of the same certificate can't both go through
export async function findByIdForUpdate(id: number) {
  const [row] = await db
    .select()
    .from(companyCertificates)
    .where(eq(companyCertificates.id, id))
    .for("update");
  return row;
}

export async function setReplacedBy(id: number, replacedById: number) {
  await db.update(companyCertificates).set({ replacedById }).where(eq(companyCertificates.id, id));
}
