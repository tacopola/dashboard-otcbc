import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Undoes migration 0017_certificate_renewals (run it before 0016's rollback when
// rolling back further):
//   docker compose stop backend
//   docker compose run --rm migrate npx tsx scripts/rollback/0017_certificate_renewals.ts
//   ./scripts/deploy.sh <previous-sha>
// Certificates that were renewed keep both records; without the link the old one
// counts again, so it shows as expired until someone deletes it

const MIGRATION = "0017_certificate_renewals";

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

export async function rollback(client: pg.ClientBase) {
  await client.query("BEGIN");
  try {
    const { rows } = await client.query<{ n: number }>(`
      select (select count(*) from employee_certifications where replaced_by_id is not null)
           + (select count(*) from company_certificates where replaced_by_id is not null) as n`);
    await client.query(`
      alter table employee_certifications drop column replaced_by_id;
      alter table company_certificates drop column replaced_by_id;
    `);
    await client.query("delete from drizzle.__drizzle_migrations where created_at = $1", [
      migrationCreatedAt(),
    ]);
    await client.query("insert into audit_log (action, summary, actor_email) values ($1, $2, $3)", [
      "migration.rollback",
      `Rolled back ${MIGRATION}`,
      "system (rollback)",
    ]);
    await client.query("COMMIT");
    return { renewedBefore: Number(rows[0].n) };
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
    const { renewedBefore } = await rollback(client);
    console.log(`Rolled back ${MIGRATION}.`);
    if (renewedBefore) {
      console.log(
        `  ${renewedBefore} renewed certificates count as current again (both the old and the new record).`
      );
    }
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
