import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../config/env";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });

const base: Database = drizzle(pool, { schema });
const currentTx = new AsyncLocalStorage<Database>();

// Inside inTransaction (every API request), the request's transaction.
// Elsewhere (the reminder job, scripts), the pool
export const db: Database = new Proxy(base, {
  get(target, prop) {
    const tx = currentTx.getStore() ?? target;
    const value = Reflect.get(tx, prop, tx);
    return typeof value === "function" ? value.bind(tx) : value;
  },
});

// One connection runs one query at a time. Services fire queries in parallel
// (Promise.all), which inside a transaction all share one connection, so queue them
function oneQueryAtATime(client: pg.PoolClient): pg.PoolClient {
  let queue: Promise<unknown> = Promise.resolve();
  const query = (...args: unknown[]) => {
    const run = queue.then(() => (client.query as (...a: unknown[]) => Promise<unknown>)(...args));
    queue = run.catch(() => undefined);
    return run;
  };
  return Object.assign(Object.create(client), { query });
}

// Runs fn in one transaction; `db` is that transaction inside it
export async function inTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let failed: Error | undefined;
  try {
    return await drizzle(oneQueryAtATime(client), { schema }).transaction((tx) =>
      currentTx.run(tx as unknown as Database, fn)
    );
  } catch (err) {
    failed = err as Error;
    throw err;
  } finally {
    // After a failure, drop the connection rather than reuse it
    client.release(failed);
  }
}
