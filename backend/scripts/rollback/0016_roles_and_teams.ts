import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Undoes migration 0016_roles_and_teams, so the release before it can run again.
// Run it before 0015's rollback when rolling back both:
//   docker compose stop backend
//   docker compose run --rm migrate npx tsx scripts/rollback/0016_roles_and_teams.ts
//   ./scripts/deploy.sh <previous-sha>
// Roles go back to users.role: Tenant admin -> it; User -> hr if in the HR team,
// otherwise admin. Viewers have no old role: they become admin and are deactivated.
// Teams and the reminder routing are dropped (the old release emails admin and HR)

const MIGRATION = "0016_roles_and_teams";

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
    await client.query(`
      update users u set role = case r.key
        when 'tenant_admin' then 'it'
        when 'user' then case when exists (
          select 1 from team_members tm join teams t on t.id = tm.team_id
          where tm.user_id = u.id and t.name = 'HR'
        ) then 'hr' else 'admin' end
        else 'admin' end::role
      from user_roles ur join roles r on r.id = ur.role_id
      where ur.user_id = u.id
    `);
    const { rows: viewers } = await client.query<{ email: string }>(`
      update users u set status = 'suspended', active = false
      from user_roles ur join roles r on r.id = ur.role_id
      where ur.user_id = u.id and r.key = 'viewer'
      returning u.email
    `);
    // Accounts without a role (shouldn't exist) can't sign in to the old release either
    const { rows: noRole } = await client.query<{ email: string }>(
      "update users set role = 'admin', status = 'suspended', active = false where role is null returning email"
    );

    await client.query(`
      alter table app_settings drop column employee_team_id, drop column company_team_id;
      drop table team_members;
      drop table teams;
      drop table user_roles;
      drop table roles;
      alter table users alter column role set not null;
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
    return { deactivated: [...viewers, ...noRole].map((r) => r.email) };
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
    const result = await rollback(client);
    console.log(`Rolled back ${MIGRATION}.`);
    if (result.deactivated.length) {
      console.log(`  Deactivated (no old role): ${result.deactivated.join(", ")}`);
    }
    console.log("Next: roll back 0015 too, or deploy the release before this one.");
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
