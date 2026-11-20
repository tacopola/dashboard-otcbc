import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

// Undoes migration 0018_sixty_day_reminders (run it before 0017's rollback when
// rolling back further):
//   docker compose stop backend
//   docker compose run --rm migrate npx tsx scripts/rollback/0018_sixty_day_reminders.ts
//   ./scripts/deploy.sh <previous-sha>
// Postgres can't drop an enum value, so the type is rebuilt without '60_day'.
// 60-day reminders already sent are removed from the reminder log; the previous
// release then sends its own 30/14/7-day reminders as usual

const MIGRATION = "0018_sixty_day_reminders";
const LOG_TABLES = [
  "notification_log",
  "company_notification_log",
  "equipment_notification_log",
  "work_pass_notification_log",
  "passport_notification_log",
];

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
    let removed = 0;
    for (const table of LOG_TABLES) {
      const res = await client.query(`delete from ${table} where notification_type = '60_day'`);
      removed += res.rowCount ?? 0;
    }
    await client.query(`
      alter type notification_type rename to notification_type_0018;
      create type notification_type as enum ('30_day', '14_day', '7_day', 'expired');
    `);
    for (const table of LOG_TABLES) {
      await client.query(
        `alter table ${table} alter column notification_type type notification_type using notification_type::text::notification_type`
      );
    }
    await client.query("drop type notification_type_0018");
    await client.query("delete from drizzle.__drizzle_migrations where created_at = $1", [
      migrationCreatedAt(),
    ]);
    await client.query("insert into audit_log (action, summary, actor_email) values ($1, $2, $3)", [
      "migration.rollback",
      `Rolled back ${MIGRATION}`,
      "system (rollback)",
    ]);
    await client.query("COMMIT");
    return { removedReminders: removed };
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
    const { removedReminders } = await rollback(client);
    console.log(`Rolled back ${MIGRATION}.`);
    if (removedReminders) console.log(`  Removed ${removedReminders} 60-day reminder log entries.`);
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
