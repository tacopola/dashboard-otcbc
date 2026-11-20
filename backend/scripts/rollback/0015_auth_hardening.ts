import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import pg from "pg";
import { encryptLegacyTotp, fieldCipher, NRIC_CONTEXT, TOTP_CONTEXT } from "../../src/lib/crypto";

// Undoes migration 0015_auth_hardening and its data steps, so the previous release
// can run again. Stop the backend first; afterwards deploy the previous version.
//   docker compose stop backend
//   docker compose run --rm migrate npx tsx scripts/rollback/0015_auth_hardening.ts
//   ./scripts/deploy.sh <previous-sha>
// Needs MIGRATION_DATABASE_URL, PII_ENCRYPTION_KEY, MFA_ENCRYPTION_KEY and
// LEGACY_JWT_SECRET (the old JWT_SECRET, which the previous release needs again).
// What can't be undone, and is printed at the end:
//  - accounts that signed in since have Argon2id hashes, which the previous release
//    can't check: IT sets them a new password there
//  - invited accounts that never chose a password are deactivated
//  - sessions end (everyone signs in again)

const MIGRATION = "0015_auth_hardening";

interface Keys {
  PII_ENCRYPTION_KEY?: string;
  MFA_ENCRYPTION_KEY?: string;
  LEGACY_JWT_SECRET?: string;
}

function required(keys: Keys, name: keyof Keys): string {
  const value = keys[name];
  if (!value) throw new Error(`${name} must be set`);
  return value;
}

function migrationCreatedAt(): number {
  const journal = JSON.parse(
    fs.readFileSync(
      path.resolve(import.meta.dirname, "../../src/db/migrations/meta/_journal.json"),
      "utf8"
    )
  ) as { entries: { tag: string; when: number }[] };
  const entry = journal.entries.find((e) => e.tag === MIGRATION);
  if (!entry) throw new Error(`${MIGRATION} is not in the journal`);
  return entry.when;
}

export async function rollback(client: pg.ClientBase, keys: Keys) {
  const pii = fieldCipher(required(keys, "PII_ENCRYPTION_KEY"), "PII_ENCRYPTION_KEY");
  const mfa = fieldCipher(required(keys, "MFA_ENCRYPTION_KEY"), "MFA_ENCRYPTION_KEY");
  const legacy = required(keys, "LEGACY_JWT_SECRET");

  await client.query("BEGIN");
  try {
    // NRIC/FIN back to the plaintext column
    const { rows: employees } = await client.query<{ id: number; enc: string }>(
      "select id, nric_fin_enc as enc from employees where nric_fin_enc is not null"
    );
    for (const e of employees) {
      await client.query("update employees set nric_fin = $1 where id = $2", [
        pii.decrypt(e.enc, NRIC_CONTEXT),
        e.id,
      ]);
    }

    // TOTP secrets back to the JWT_SECRET-derived key
    const { rows: secrets } = await client.query<{ id: number; secret: string }>(
      "select id, totp_secret as secret from users where totp_secret like 'v1:%'"
    );
    for (const u of secrets) {
      const plain = mfa.decrypt(u.secret, TOTP_CONTEXT);
      await client.query("update users set totp_secret = $1 where id = $2", [
        encryptLegacyTotp(plain, legacy),
        u.id,
      ]);
    }

    // Invited accounts have no password: an unusable one, and deactivated
    const unusable = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
    const { rows: invited } = await client.query<{ email: string }>(
      "update users set password_hash = $1, status = 'suspended' where password_hash is null returning email",
      [unusable]
    );
    const { rows: argon } = await client.query<{ email: string }>(
      "select email from users where password_hash like '$argon2%' order by email"
    );
    await client.query("update users set active = (status = 'active')");

    await client.query(`
      drop table sessions;
      drop table auth_tokens;
      drop table mfa_recovery_codes;
      drop table app_settings;
      alter table users drop column status, drop column mfa_last_step,
        drop column failed_login_count, drop column locked_until;
      alter table users alter column password_hash set not null;
      alter table employees drop column nric_fin_enc;
      drop type user_status;
      drop type mfa_policy;
      drop type auth_token_purpose;
    `);
    await client.query("delete from drizzle.__drizzle_migrations where created_at = $1", [
      migrationCreatedAt(),
    ]);
    await client.query("insert into audit_log (action, summary, actor_email) values ($1, $2, $3)", [
      "migration.rollback",
      `Rolled back ${MIGRATION}: ${employees.length} NRIC/FIN values decrypted, ${secrets.length} TOTP secrets re-encrypted`,
      "system (rollback)",
    ]);
    await client.query("COMMIT");
    return {
      nricDecrypted: employees.length,
      totpReencrypted: secrets.length,
      deactivatedInvites: invited.map((r) => r.email),
      needNewPassword: argon.map((r) => r.email),
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("MIGRATION_DATABASE_URL must be set");
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const result = await rollback(client, process.env);
    console.log(`Rolled back ${MIGRATION}.`);
    console.log(`  NRIC/FIN decrypted: ${result.nricDecrypted}`);
    console.log(`  TOTP secrets re-encrypted: ${result.totpReencrypted}`);
    if (result.deactivatedInvites.length) {
      console.log(`  Deactivated (invite not accepted): ${result.deactivatedInvites.join(", ")}`);
    }
    if (result.needNewPassword.length) {
      console.log(`  IT must set a new password for: ${result.needNewPassword.join(", ")}`);
    }
    console.log("Now deploy the previous version: ./scripts/deploy.sh <previous-sha>");
  } finally {
    await client.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("Rollback failed:", err);
    process.exit(1);
  });
}
