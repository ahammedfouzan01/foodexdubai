// Vercel Postgres integrations often provide POSTGRES_URL rather than DATABASE_URL.
// Keep this server-only; never expose a database connection string to the browser.
export function getDatabaseUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING || "";
}

export function isDatabaseConfigured() {
  return Boolean(getDatabaseUrl());
}
