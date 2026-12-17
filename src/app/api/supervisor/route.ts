import { NextResponse } from "next/server";
import { db } from "@/db";
import { supervisorAccounts, orders, cateringRequests } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { verifyPassword } from "@/lib/customer-auth";
import { clearSupervisorSession, getSupervisor, setSupervisorSession } from "@/lib/supervisor-auth";
import { databaseUnavailableResponse } from "@/lib/database-status";

export const dynamic = "force-dynamic";
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  const unavailable = databaseUnavailableResponse();
  if (unavailable) return unavailable;
  const supervisor = await getSupervisor();
  if (!supervisor) return fail("Supervisor sign-in required.", 401);
  const [allOrders, catering] = await Promise.all([db.select().from(orders).orderBy(desc(orders.createdAt)), db.select().from(cateringRequests).orderBy(desc(cateringRequests.createdAt))]);
  return NextResponse.json({ supervisor: { id: supervisor.id, name: supervisor.name, username: supervisor.username }, orders: allOrders, catering }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return fail("Invalid request."); }
  const action = String(body.action || "");
  if (action !== "logout") {
    const unavailable = databaseUnavailableResponse();
    if (unavailable) return unavailable;
  }
  if (action === "login") {
    if (!(process.env.CUSTOMER_SESSION_SECRET || process.env.ADMIN_PASSWORD)) return fail("Supervisor login is unavailable. Set CUSTOMER_SESSION_SECRET in Vercel and redeploy.", 503);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const [account] = await db.select().from(supervisorAccounts).where(eq(supervisorAccounts.username, username)).limit(1);
    if (!account?.active || !(await verifyPassword(password, account.passwordHash))) return fail("Invalid supervisor credentials.", 401);
    await setSupervisorSession(account.id);
    return NextResponse.json({ supervisor: { id: account.id, name: account.name, username: account.username } });
  }
  if (action === "logout") { await clearSupervisorSession(); return NextResponse.json({ success: true }); }
  if (!(await getSupervisor())) return fail("Supervisor sign-in required.", 401);
  if (action === "orderStatus") {
    const id = Number(body.id);
    const status = String(body.status || "");
    if (!Number.isInteger(id) || !["New", "Processing", "Shipped", "Delivered", "Cancelled"].includes(status)) return fail("Invalid order update.");
    const [updated] = await db.update(orders).set({ status }).where(eq(orders.id, id)).returning({ id: orders.id });
    return updated ? NextResponse.json({ success: true }) : fail("Order not found.", 404);
  }
  if (action === "cateringStatus") {
    const id = Number(body.id);
    const status = String(body.status || "");
    if (!Number.isInteger(id) || !["New", "Contacted", "Confirmed", "Closed"].includes(status)) return fail("Invalid catering update.");
    const [updated] = await db.update(cateringRequests).set({ status }).where(eq(cateringRequests.id, id)).returning({ id: cateringRequests.id });
    return updated ? NextResponse.json({ success: true }) : fail("Request not found.", 404);
  }
  return fail("Supervisor action not permitted.", 403);
}
