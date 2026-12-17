import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/database-url";

export function databaseUnavailableResponse() {
  if (isDatabaseConfigured()) return null;
  return NextResponse.json({ error: "Foodex online services are unavailable until a hosted PostgreSQL database is configured. Set DATABASE_URL or POSTGRES_URL in Vercel and redeploy." }, { status: 503 });
}
