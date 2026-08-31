import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

// Next.js dev-mode hot reload re-evaluates this module on every edit, which
// would otherwise leak a new connection pool each time — cache it globally.
const globalForDb = globalThis as unknown as { pgPool?: pg.Pool };

const pool =
  globalForDb.pgPool ??
  new pg.Pool({
    connectionString: process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgPool = pool;
}

export const db = drizzle(pool, { schema });
