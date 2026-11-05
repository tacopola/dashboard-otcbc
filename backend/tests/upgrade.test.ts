// The upgrade path production takes: a database at the current production schema
// (migrations 0000-0014) with data, migrated to this release. Checks the data steps:
// NRIC/FIN encrypted and every value decrypts to the original, TOTP secrets re-encrypted
// and still verifying, idempotent, refusing to run without keys, and an append-only audit log.
// Needs TEST_OWNER_DATABASE_URL: a role that can CREATE DATABASE and CREATE ROLE
// (locally the throwaway container's superuser)
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Secret, TOTP } from "otpauth";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ownerUrl = process.env.TEST_OWNER_DATABASE_URL;
const MIGRATIONS = path.resolve(import.meta.dirname, "../src/db/migrations");
// The last migration in production before this release
const PRODUCTION_LAST = 14;

const LEGACY_JWT_SECRET = "the-old-jwt-secret";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";
const NRICS = ["S1234567D", "G1234567X", "s7654321f ", "M1234567K"];

describe.skipIf(!ownerUrl)("upgrade from the production schema", async () => {
  const { encryptLegacyTotp, fieldCipher, NRIC_CONTEXT, TOTP_CONTEXT } =
    await import("../src/lib/crypto");
  const { runDataSteps, APP_DB_ROLE } = await import("../src/db/data-steps");
  const { decryptSecret, verifyCode } = await import("../src/lib/totp");
  const schema = await import("../src/db/schema");

  // The same keys the app uses in tests (vitest.config.ts)
  const KEYS = {
    MFA_ENCRYPTION_KEY: process.env.MFA_ENCRYPTION_KEY!,
    PII_ENCRYPTION_KEY: process.env.PII_ENCRYPTION_KEY!,
    LEGACY_JWT_SECRET,
    APP_DB_PASSWORD: "app-role-test-password",
  };
  const dbName = `upgrade_${crypto.randomUUID().slice(0, 8)}`;
  const urlFor = (user?: string, password?: string) => {
    const u = new URL(ownerUrl!);
    u.pathname = `/${dbName}`;
    if (user) {
      u.username = user;
      u.password = password!;
    }
    return u.toString();
  };

  const admin = new pg.Client({ connectionString: ownerUrl });
  let pool: pg.Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let productionFolder: string;

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${dbName}`);
    pool = new pg.Pool({ connectionString: urlFor() });
    // afterAll drops this database WITH (FORCE), which ends any connection still
    // closing with 57P01. Expected; anything else is still an error
    pool.on("error", (err) => {
      if ((err as { code?: string }).code !== "57P01") throw err;
    });
    db = drizzle(pool, { schema });

    // Only the migrations production has
    productionFolder = await fs.mkdtemp(path.join(os.tmpdir(), "prod-migrations-"));
    await fs.mkdir(path.join(productionFolder, "meta"));
    const journal = JSON.parse(
      await fs.readFile(path.join(MIGRATIONS, "meta/_journal.json"), "utf8")
    );
    journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= PRODUCTION_LAST);
    await fs.writeFile(path.join(productionFolder, "meta/_journal.json"), JSON.stringify(journal));
    for (const e of journal.entries) {
      await fs.copyFile(
        path.join(MIGRATIONS, `${e.tag}.sql`),
        path.join(productionFolder, `${e.tag}.sql`)
      );
    }
    await migrate(db, { migrationsFolder: productionFolder });

    // Rows shaped like production's, using only columns that exist at migration 0014
    await pool.query(
      `insert into users (name, email, password_hash, role, active, totp_secret, totp_enabled)
       values ('Ada', 'ada@prod.test', 'hash', 'admin', true, null, false),
              ('Hana', 'hana@prod.test', 'hash', 'hr', false, null, false),
              ('Ivan', 'ivan@prod.test', 'hash', 'it', true, $1, true),
              ('Iris', 'iris@prod.test', 'hash', 'it', true, $2, false)`,
      [encryptLegacyTotp(TOTP_SECRET, LEGACY_JWT_SECRET), "garbage.half.finished"]
    );
    for (const [i, nric] of NRICS.entries()) {
      await pool.query(
        `insert into employees (name, employee_type, nric_fin) values ($1, 'worker', $2)`,
        [`Employee ${i}`, nric]
      );
    }
    await pool.query(`insert into employees (name, employee_type) values ('No NRIC', 'worker')`);
    await pool.query(`insert into audit_log (action, summary) values ('test.before', 'before')`);
  });

  afterAll(async () => {
    await pool?.end();
    await admin.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
    await admin.end();
    if (productionFolder) await fs.rm(productionFolder, { recursive: true, force: true });
  });

  it("refuses to run without the keys it needs, changing nothing", async () => {
    await migrate(db, { migrationsFolder: MIGRATIONS });
    await expect(runDataSteps(db, {})).rejects.toThrow(/PII_ENCRYPTION_KEY must be set/);
    await expect(
      runDataSteps(db, {
        PII_ENCRYPTION_KEY: KEYS.PII_ENCRYPTION_KEY,
        MFA_ENCRYPTION_KEY: KEYS.MFA_ENCRYPTION_KEY,
      })
    ).rejects.toThrow(/LEGACY_JWT_SECRET must be set/);
    await expect(runDataSteps(db, { ...KEYS, LEGACY_JWT_SECRET: "wrong-secret" })).rejects.toThrow(
      /can't read the 2FA setup of ivan@prod.test/
    );
    const { rows } = await pool.query(
      `select count(*)::int n from employees where nric_fin is not null`
    );
    expect(rows[0].n).toBe(NRICS.length);
  });

  it("encrypts every NRIC/FIN, each decrypting to its original value", async () => {
    const result = await runDataSteps(db, KEYS);
    expect(result).toEqual({ nricEncrypted: NRICS.length, totpReencrypted: 2 });
    const pii = fieldCipher(KEYS.PII_ENCRYPTION_KEY);
    const { rows } = await pool.query(
      `select name, nric_fin, nric_fin_enc from employees order by id`
    );
    expect(rows.map((r) => r.nric_fin)).toEqual(rows.map(() => null));
    expect(rows.map((r) => r.nric_fin_enc && pii.decrypt(r.nric_fin_enc, NRIC_CONTEXT))).toEqual([
      ...NRICS,
      null,
    ]);
    // Bound to its column: the same ciphertext doesn't open as a TOTP secret
    expect(() => pii.decrypt(rows[0].nric_fin_enc, TOTP_CONTEXT)).toThrow();
  });

  it("re-encrypts TOTP secrets so existing authenticator apps keep working", async () => {
    const { rows } = await pool.query(
      `select email, totp_secret, totp_enabled from users order by id`
    );
    const ivan = rows.find((r) => r.email === "ivan@prod.test");
    expect(ivan.totp_secret).toMatch(/^v1:/);
    const secret = decryptSecret(ivan.totp_secret)!;
    expect(secret).toBe(TOTP_SECRET);
    const now = Date.now();
    const code = new TOTP({ secret: Secret.fromBase32(TOTP_SECRET) }).generate({ timestamp: now });
    expect(verifyCode(secret, code, now)).not.toBeNull();
    // An unreadable, never-finished setup is cleared: she starts again at sign-in
    expect(rows.find((r) => r.email === "iris@prod.test").totp_secret).toBeNull();
  });

  it("keeps accounts as they were", async () => {
    const { rows } = await pool.query(
      `select email, role, status, password_hash from users order by id`
    );
    expect(rows.map((r) => [r.email, r.role, r.status, r.password_hash])).toEqual([
      ["ada@prod.test", "admin", "active", "hash"],
      ["hana@prod.test", "hr", "suspended", "hash"],
      ["ivan@prod.test", "it", "active", "hash"],
      ["iris@prod.test", "it", "active", "hash"],
    ]);
  });

  it("maps it to Tenant admin, admin and hr to User plus their team, and routes reminders", async () => {
    const { rows } = await pool.query(`
      select u.email, r.key as role, coalesce(string_agg(t.name, ',' order by t.name), '') as teams
      from users u
      join user_roles ur on ur.user_id = u.id
      join roles r on r.id = ur.role_id
      left join team_members tm on tm.user_id = u.id
      left join teams t on t.id = tm.team_id
      group by u.id, r.key order by u.id`);
    expect(rows.map((r) => [r.email, r.role, r.teams])).toEqual([
      ["ada@prod.test", "user", "Administrative"],
      ["hana@prod.test", "user", "HR"],
      ["ivan@prod.test", "tenant_admin", ""],
      ["iris@prod.test", "tenant_admin", ""],
    ]);
    const { rows: settings } = await pool.query(`
      select s.mfa_policy, e.name as employee_team, c.name as company_team
      from app_settings s
      left join teams e on e.id = s.employee_team_id
      left join teams c on c.id = s.company_team_id`);
    expect(settings).toEqual([
      { mfa_policy: "optional", employee_team: "HR", company_team: "Administrative" },
    ]);
  });

  it("is idempotent", async () => {
    expect(await runDataSteps(db, KEYS)).toEqual({ nricEncrypted: 0, totpReencrypted: 0 });
    const { rows } = await pool.query(
      `select action from audit_log where action like 'migration.%' order by id`
    );
    expect(rows.map((r) => r.action)).toEqual([
      "migration.nric_encrypted",
      "migration.totp_reencrypted",
    ]);
  });

  it("gives the app a role whose audit log is append-only", async () => {
    const app = new pg.Client({ connectionString: urlFor(APP_DB_ROLE, KEYS.APP_DB_PASSWORD) });
    await app.connect();
    try {
      await app.query(`insert into audit_log (action, summary) values ('test.after', 'after')`);
      expect((await app.query(`select count(*)::int n from audit_log`)).rows[0].n).toBeGreaterThan(
        1
      );
      await expect(app.query(`update audit_log set summary = 'changed'`)).rejects.toThrow(
        /permission denied/
      );
      await expect(app.query(`delete from audit_log`)).rejects.toThrow(/permission denied/);
      // Everything else works as before
      await app.query(`update employees set department = 'Ops' where name = 'No NRIC'`);
    } finally {
      await app.end();
    }
  });

  it("rolls back to the production schema and data, and upgrades again", async () => {
    const { rollback } = await import("../scripts/rollback/0015_auth_hardening");
    const { rollback: rollbackRoles } = await import("../scripts/rollback/0016_roles_and_teams");
    const { rollback: rollbackRenewals } =
      await import("../scripts/rollback/0017_certificate_renewals");
    const { rollback: rollbackSixtyDay } =
      await import("../scripts/rollback/0018_sixty_day_reminders");
    const { decryptLegacyTotp } = await import("../src/lib/crypto");
    // Someone signed in (Argon2id hash) and someone was invited after the upgrade
    await pool.query(
      `update users set password_hash = '$argon2id$v=19$x' where email = 'ada@prod.test'`
    );
    // A viewer invited after the upgrade (no old role exists for viewers)
    await pool.query(`
      with u as (insert into users (name, email, status) values ('New', 'new@prod.test', 'invited') returning id)
      insert into user_roles (user_id, role_id) select u.id, r.id from u, roles r where r.key = 'viewer'`);

    const client = await pool.connect();
    try {
      // Newest first
      expect(await rollbackSixtyDay(client)).toEqual({ removedReminders: 0 });
      expect(await rollbackRenewals(client)).toEqual({ renewedBefore: 0 });
      expect(await rollbackRoles(client)).toEqual({ deactivated: ["new@prod.test"] });
      const { rows: roles } = await client.query(`select email, role from users order by id`);
      expect(roles.map((r) => [r.email, r.role])).toEqual([
        ["ada@prod.test", "admin"],
        ["hana@prod.test", "hr"],
        ["ivan@prod.test", "it"],
        ["iris@prod.test", "it"],
        ["new@prod.test", "admin"],
      ]);
      const result = await rollback(client, KEYS);
      expect(result).toMatchObject({
        nricDecrypted: NRICS.length,
        totpReencrypted: 1,
        deactivatedInvites: ["new@prod.test"],
        needNewPassword: ["ada@prod.test"],
      });
    } finally {
      client.release();
    }

    const { rows: tables } = await pool.query(
      `select to_regclass('sessions') s, to_regclass('app_settings') a`
    );
    expect(tables).toEqual([{ s: null, a: null }]);
    const { rows: employees } = await pool.query(`select nric_fin from employees order by id`);
    expect(employees.map((r) => r.nric_fin)).toEqual([...NRICS, null]);
    const { rows: users } = await pool.query(
      `select email, active, totp_secret from users order by id`
    );
    const ivan = users.find((u) => u.email === "ivan@prod.test");
    expect(decryptLegacyTotp(ivan.totp_secret, LEGACY_JWT_SECRET)).toBe(TOTP_SECRET);
    expect(users.map((u) => [u.email, u.active])).toEqual([
      ["ada@prod.test", true],
      ["hana@prod.test", false],
      ["ivan@prod.test", true],
      ["iris@prod.test", true],
      ["new@prod.test", false],
    ]);

    // Upgrading again works, with the same role mapping
    await migrate(db, { migrationsFolder: MIGRATIONS });
    const { rows: again } = await pool.query(`
      select u.email, r.key from users u join user_roles ur on ur.user_id = u.id
      join roles r on r.id = ur.role_id where u.email = 'hana@prod.test'`);
    expect(again).toEqual([{ email: "hana@prod.test", key: "user" }]);
    expect(await runDataSteps(db, KEYS)).toEqual({
      nricEncrypted: NRICS.length,
      totpReencrypted: 1,
    });
  });
});
