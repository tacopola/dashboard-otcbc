import { and, eq, ne } from "drizzle-orm";
import { db } from "../../db";
import { users } from "../../db/schema";

type NewUser = typeof users.$inferInsert;

// Never select password_hash unless the caller actually needs to verify it.
const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
};

export type PublicUser = { id: number; name: string; email: string; role: "admin" | "hr" };

export function list(): Promise<PublicUser[]> {
  return db.select(publicColumns).from(users).orderBy(users.id);
}

export async function findById(id: number): Promise<PublicUser | undefined> {
  const [row] = await db.select(publicColumns).from(users).where(eq(users.id, id));
  return row;
}

/** Includes password_hash — for login only. */
export async function findByEmailWithPassword(email: string) {
  const [row] = await db.select().from(users).where(eq(users.email, email));
  return row;
}

export async function emailTaken(email: string, exceptId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(exceptId ? and(eq(users.email, email), ne(users.id, exceptId)) : eq(users.email, email));
  return Boolean(row);
}

export function listEmails(): Promise<{ email: string }[]> {
  return db.select({ email: users.email }).from(users);
}

export async function create(values: NewUser): Promise<PublicUser> {
  const [row] = await db.insert(users).values(values).returning(publicColumns);
  return row;
}

export async function update(id: number, values: Partial<NewUser>): Promise<PublicUser | undefined> {
  const [row] = await db.update(users).set(values).where(eq(users.id, id)).returning(publicColumns);
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  return rows.length > 0;
}
