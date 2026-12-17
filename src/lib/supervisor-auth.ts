import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/db";
import { supervisorAccounts } from "@/db/schema";
import { eq } from "drizzle-orm";

const cookieName = "foodex_supervisor";
const secret = () => process.env.CUSTOMER_SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
const signature = (value: string) => createHmac("sha256", secret()).update(`supervisor:${value}`).digest("hex");

export async function setSupervisorSession(id: number) {
  if (!secret()) throw new Error("A server session secret is required");
  const payload = `${id}.${Date.now() + 12 * 60 * 60 * 1000}`;
  (await cookies()).set(cookieName, `${payload}.${signature(payload)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 60 * 60 });
}

export async function getSupervisor() {
  if (!secret()) return null;
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  const [id, expires, sig] = token.split(".");
  const payload = `${id}.${expires}`;
  const expected = signature(payload);
  if (!Number.isInteger(Number(id)) || Number(id) < 1 || Number(expires) < Date.now() || !sig || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const [account] = await db.select().from(supervisorAccounts).where(eq(supervisorAccounts.id, Number(id))).limit(1);
  return account?.active ? account : null;
}

export async function clearSupervisorSession() { (await cookies()).delete(cookieName); }
