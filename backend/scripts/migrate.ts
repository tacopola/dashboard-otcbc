import "dotenv/config";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { runDataSteps } from "../src/db/data-steps";
import * as schema from "../src/db/schema";

// Runs as the table owner (MIGRATION_DATABASE_URL), never as the app's role.
// Locally, without it, DATABASE_URL is used
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) throw new Error("MIGRATION_DATABASE_URL must be set");

async function main() {
  const pool = new pg.Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  console.log("Running migrations...");
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, "../src/db/migrations"),
  });
  const steps = await runDataSteps(db, process.env);
  if (steps.nricEncrypted) console.log(`Encrypted ${steps.nricEncrypted} NRIC/FIN values.`);
  if (steps.totpReencrypted) console.log(`Re-encrypted ${steps.totpReencrypted} TOTP secrets.`);
  console.log("Migrations complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
