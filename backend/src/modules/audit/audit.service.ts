import type { Actor } from "../../lib/session";
import * as auditRepository from "./audit.repository";
import type { ListAuditLogQuery } from "./audit.schema";

interface AuditEntry {
  // e.g. "user.create"
  action: string;
  entityType?: string;
  entityId?: number;
  // Shown as-is in the IT portal
  summary: string;
}

// Saves an audit entry in the request's transaction: if it fails, the change fails too.
// Never put passwords, tokens, NRIC/FIN or document contents in the summary
export async function record(actor: Actor | null, entry: AuditEntry, actorEmail?: string) {
  await auditRepository.insert({
    ...entry,
    actorId: actor?.id ?? null,
    actorEmail: actor?.email ?? actorEmail ?? null,
    ipAddress: actor?.ip ?? null,
  });
}

export function list(query: ListAuditLogQuery) {
  return auditRepository.list(query);
}
