import type { Actor } from "../../lib/session";
import * as auditRepository from "./audit.repository";
import type { ListAuditLogQuery } from "./audit.schema";

export interface AuditEntry {
  /** Dotted verb, e.g. "user.create", "auth.login_failed". */
  action: string;
  entityType?: string;
  entityId?: number;
  /** Human-readable, shown as-is in the IT portal. */
  summary: string;
}

/**
 * Records an action. A failure here is logged, never thrown: by the time we
 * audit, the action itself has already succeeded and must not be reported
 * to the user as failed.
 */
export async function record(actor: Actor | null, entry: AuditEntry, actorEmail?: string) {
  try {
    await auditRepository.insert({
      ...entry,
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? actorEmail ?? null,
      ipAddress: actor?.ip ?? null,
    });
  } catch (err) {
    console.error("[audit] failed to record", entry, err);
  }
}

export function list(query: ListAuditLogQuery) {
  return auditRepository.list(query);
}
