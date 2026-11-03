import { and, eq, isNotNull, like, not, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { decryptLegacyTotp, fieldCipher, NRIC_CONTEXT, TOTP_CONTEXT } from "../lib/crypto";
import * as schema from "./schema";
import { auditLog, employees, users } from "./schema";

// Data changes that need application keys, so they can't be plain SQL migrations.
// `npm run db:migrate` runs them after the SQL migrations, as the owner, in one
// transaction. Each is idempotent and fails loudly instead of guessing when a key is missing.

type Database = NodePgDatabase<typeof schema>;

export interface DataStepKeys {
  PII_ENCRYPTION_KEY?: string;
  MFA_ENCRYPTION_KEY?: string;
  // The old JWT_SECRET: TOTP secrets used to be encrypted with a key derived from it
  LEGACY_JWT_SECRET?: string;
}

function required(keys: DataStepKeys, name: keyof DataStepKeys, why: string): string {
  const value = keys[name];
  if (!value) throw new Error(`${name} must be set: ${why}`);
  return value;
}

const systemAudit = (action: string, summary: string) => ({
  action,
  summary,
  actorEmail: "system (db:migrate)",
});

// Plaintext NRIC/FIN -> nric_fin_enc. Each value is decrypted again and compared
// before the plaintext is cleared; any mismatch rolls the whole step back
async function encryptNric(db: Database, keys: DataStepKeys) {
  const rows = await db
    .select({ id: employees.id, plain: employees.nricFinPlaintext })
    .from(employees)
    .where(isNotNull(employees.nricFinPlaintext));
  if (rows.length === 0) return 0;
  const why = `${rows.length} NRIC/FIN values are not encrypted yet`;
  const pii = fieldCipher(required(keys, "PII_ENCRYPTION_KEY", why), "PII_ENCRYPTION_KEY");
  for (const row of rows) {
    const enc = pii.encrypt(row.plain!, NRIC_CONTEXT);
    if (pii.decrypt(enc, NRIC_CONTEXT) !== row.plain) {
      throw new Error(`NRIC/FIN of employee ${row.id} did not decrypt to its original value`);
    }
    await db
      .update(employees)
      .set({ nricFinEnc: enc, nricFinPlaintext: null })
      .where(eq(employees.id, row.id));
  }
  await db
    .insert(auditLog)
    .values(systemAudit("migration.nric_encrypted", `Encrypted ${rows.length} NRIC/FIN values`));
  return rows.length;
}

// Old TOTP secrets -> MFA_ENCRYPTION_KEY. The secret itself doesn't change, so
// authenticator apps keep working
async function reencryptTotp(db: Database, keys: DataStepKeys) {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      secret: users.totpSecret,
      enabled: users.totpEnabled,
    })
    .from(users)
    .where(and(isNotNull(users.totpSecret), not(like(users.totpSecret, "v1:%"))));
  if (rows.length === 0) return 0;
  const why = `${rows.length} TOTP secrets use the old JWT_SECRET encryption`;
  const legacySecret = required(keys, "LEGACY_JWT_SECRET", why);
  const mfa = fieldCipher(required(keys, "MFA_ENCRYPTION_KEY", why), "MFA_ENCRYPTION_KEY");
  const unreadable: string[] = [];
  for (const row of rows) {
    let plain: string;
    try {
      plain = decryptLegacyTotp(row.secret!, legacySecret);
    } catch {
      // A half-finished setup is simply started again; an enabled one needs a decision
      if (row.enabled) unreadable.push(row.email);
      else await db.update(users).set({ totpSecret: null }).where(eq(users.id, row.id));
      continue;
    }
    const enc = mfa.encrypt(plain, TOTP_CONTEXT);
    if (mfa.decrypt(enc, TOTP_CONTEXT) !== plain) {
      throw new Error(`TOTP secret of user ${row.id} did not decrypt to its original value`);
    }
    await db.update(users).set({ totpSecret: enc }).where(eq(users.id, row.id));
  }
  if (unreadable.length) {
    throw new Error(
      `LEGACY_JWT_SECRET can't read the 2FA setup of ${unreadable.join(", ")}. ` +
        "Check it equals the old JWT_SECRET, or reset their 2FA on the current release " +
        "(npm run reset-2fa -- <email>) and run again."
    );
  }
  await db
    .insert(auditLog)
    .values(systemAudit("migration.totp_reencrypted", `Re-encrypted ${rows.length} TOTP secrets`));
  return rows.length;
}

export const APP_DB_ROLE = "dashboard_app";

// The app's own login role: read and write, but the audit log is append-only.
// Re-applied on every run, because a restore made with --no-privileges drops grants.
// password: sets LOGIN and the password (APP_DB_PASSWORD); without it the role can't log in
async function ensureAppRole(db: Database, password?: string) {
  await db.execute(
    sql.raw(`DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${APP_DB_ROLE}') THEN
        CREATE ROLE ${APP_DB_ROLE} NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
      END IF;
    END $$`)
  );
  if (password) {
    await db.execute(
      sql.raw(`ALTER ROLE ${APP_DB_ROLE} LOGIN PASSWORD ${pg.escapeLiteral(password)}`)
    );
  }
  for (const statement of [
    `GRANT USAGE ON SCHEMA public TO ${APP_DB_ROLE}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_DB_ROLE}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_DB_ROLE}`,
    `REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM ${APP_DB_ROLE}`,
  ]) {
    await db.execute(sql.raw(statement));
  }
}

export async function runDataSteps(
  db: Database,
  keys: DataStepKeys & { APP_DB_PASSWORD?: string }
) {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Database;
    const result = {
      nricEncrypted: await encryptNric(t, keys),
      totpReencrypted: await reencryptTotp(t, keys),
    };
    await ensureAppRole(t, keys.APP_DB_PASSWORD);
    return result;
  });
}
