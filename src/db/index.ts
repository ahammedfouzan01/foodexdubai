import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseUrl } from "@/lib/database-url";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

type DbClient = ReturnType<typeof drizzle>;
let cachedDb: DbClient | undefined;

function getDb(): DbClient {
  if (cachedDb) return cachedDb;
  const databaseUrl = getDatabaseUrl();
  if (!databaseUrl) {
    throw new Error("Database URL is required. Set DATABASE_URL or POSTGRES_URL in your hosting environment.");
  }
  const pool = globalForDb.__arenaNextJsPostgresqlPool ?? new Pool({ connectionString: databaseUrl });
  if (process.env.NODE_ENV !== "production") globalForDb.__arenaNextJsPostgresqlPool = pool;
  cachedDb = drizzle(pool);
  return cachedDb;
}

// Next.js imports route modules while collecting build configuration. Do not
// require a database connection until a route actually performs a query.
export const db: DbClient = new Proxy({} as DbClient, {
  get(_target, property) {
    const client = getDb();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
