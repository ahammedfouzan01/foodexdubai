import { db } from "@/db";
import { isDatabaseConfigured } from "@/lib/database-url";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({ ok: false, database: "unconfigured", message: "Set DATABASE_URL or POSTGRES_URL to a hosted PostgreSQL database in Vercel, then redeploy." }, { status: 503 });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json({ ok: false, database: "unreachable", message: "PostgreSQL could not be reached. Check the hosted connection string, SSL requirements, and database availability." }, { status: 503 });
  }
}
