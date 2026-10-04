import { and, count, desc, ilike, or, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { auditLog } from "../../db/schema";
import type { ListAuditLogQuery } from "./audit.schema";

type NewAuditEntry = typeof auditLog.$inferInsert;

export async function insert(values: NewAuditEntry) {
  await db.insert(auditLog).values(values);
}

export async function list({ q, action, limit, offset }: ListAuditLogQuery) {
  const filters: SQL[] = [];
  if (q) {
    // Escape LIKE wildcards so "%" or "_" in a search means the character itself.
    const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(or(ilike(auditLog.summary, pattern), ilike(auditLog.actorEmail, pattern))!);
  }
  if (action) filters.push(ilike(auditLog.action, `${action.replace(/[\\%_]/g, "\\$&")}%`));
  const where = filters.length ? and(...filters) : undefined;

  const [entries, [{ total }]] = await Promise.all([
    db
      .select()
      .from(auditLog)
      .where(where)
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(auditLog).where(where),
  ]);
  return { entries, total };
}
