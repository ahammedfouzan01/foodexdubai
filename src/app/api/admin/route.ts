import { NextResponse } from "next/server";
import { db } from "@/db";
import { products, orders, cateringRequests, customers, supervisorAccounts } from "@/db/schema";
import { hashPassword } from "@/lib/customer-auth";
import { desc, eq } from "drizzle-orm";
import { clearAdminSession, isAdmin, setAdminSession } from "@/lib/admin-auth";
import { getProducts } from "@/lib/catalog";
import { timingSafeEqual } from "node:crypto";
import { DELIVERY_FEE_AED, FREE_DELIVERY_AED, isDubaiArea, normalizeUaePhone } from "@/lib/uae";
import { databaseUnavailableResponse } from "@/lib/database-status";

export const dynamic = "force-dynamic";
const error = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function GET() {
  const unavailable = databaseUnavailableResponse();
  if (unavailable) return unavailable;
  if (!(await isAdmin())) return error("Unauthorized", 401);
  const [allProducts, allOrders, catering, supervisors] = await Promise.all([getProducts(), db.select().from(orders).orderBy(desc(orders.createdAt)), db.select().from(cateringRequests).orderBy(desc(cateringRequests.createdAt)), db.select({ id: supervisorAccounts.id, name: supervisorAccounts.name, username: supervisorAccounts.username, active: supervisorAccounts.active, createdAt: supervisorAccounts.createdAt }).from(supervisorAccounts).orderBy(desc(supervisorAccounts.createdAt))]);
  return NextResponse.json({ products: allProducts, orders: allOrders, catering, supervisors });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return error("Invalid request"); }
  const action = String(body.action || "");
  if (action !== "logout") {
    const unavailable = databaseUnavailableResponse();
    if (unavailable) return unavailable;
  }
  if (action === "login") {
    const input = String(body.password || "");
    const expected = process.env.ADMIN_PASSWORD || "";
    if (!expected) return error("Admin login is unavailable. Set ADMIN_PASSWORD in Vercel and redeploy.", 503);
    const a = Buffer.from(input); const b = Buffer.from(expected);
    if (!expected || a.length !== b.length || !timingSafeEqual(a, b)) return error("Incorrect password", 401);
    await setAdminSession();
    return NextResponse.json({ success: true });
  }
  if (action === "logout") { await clearAdminSession(); return NextResponse.json({ success: true }); }
  if (!(await isAdmin())) return error("Unauthorized", 401);
  if (action === "createSupervisor") {
    const name = String(body.name || "").trim().slice(0, 100);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (name.length < 2 || !/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 10) return error("Enter a name, a 3–32 character username and a password of at least 10 characters.");
    const existing = await db.select({ id: supervisorAccounts.id }).from(supervisorAccounts).where(eq(supervisorAccounts.username, username)).limit(1);
    if (existing.length) return error("That supervisor username is already in use.", 409);
    const [account] = await db.insert(supervisorAccounts).values({ name, username, passwordHash: await hashPassword(password) }).returning({ id: supervisorAccounts.id, name: supervisorAccounts.name, username: supervisorAccounts.username, active: supervisorAccounts.active });
    return NextResponse.json({ supervisor: account });
  }
  if (action === "toggleSupervisor" || action === "resetSupervisorPassword") {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id < 1) return error("Invalid supervisor ID.");
    if (action === "toggleSupervisor") {
      const [account] = await db.update(supervisorAccounts).set({ active: body.active === true }).where(eq(supervisorAccounts.id, id)).returning({ id: supervisorAccounts.id });
      return account ? NextResponse.json({ success: true }) : error("Supervisor not found.", 404);
    }
    const password = String(body.password || "");
    if (password.length < 10) return error("Use a password of at least 10 characters.");
    const [account] = await db.update(supervisorAccounts).set({ passwordHash: await hashPassword(password) }).where(eq(supervisorAccounts.id, id)).returning({ id: supervisorAccounts.id });
    return account ? NextResponse.json({ success: true }) : error("Supervisor not found.", 404);
  }
  if (action === "create" || action === "update") {
    const name = String(body.name || "").trim();
    const brand = String(body.brand || "").trim();
    const category = String(body.category || "").trim();
    const image = String(body.image || "").trim();
    const price = Number(body.price);
    const oldPrice = body.oldPrice ? Number(body.oldPrice) : null;
    if (!name || !brand || !category || !image || !Number.isInteger(price) || price < 1 || (oldPrice !== null && (!Number.isInteger(oldPrice) || oldPrice < 1))) return error("Please enter valid product details");
    const values = { name, brand, category, image, price, oldPrice, description: String(body.description || ""), badge: body.badge ? String(body.badge) : null, inStock: body.inStock !== false };
    if (action === "create") {
      const [item] = await db.insert(products).values(values).returning();
      return NextResponse.json({ product: item });
    }
    const id = Number(body.id);
    if (!Number.isInteger(id)) return error("Invalid product ID");
    const [item] = await db.update(products).set(values).where(eq(products.id, id)).returning();
    return item ? NextResponse.json({ product: item }) : error("Product not found", 404);
  }
  if (action === "delete") {
    const id = Number(body.id);
    if (!Number.isInteger(id)) return error("Invalid product ID");
    await db.delete(products).where(eq(products.id, id));
    return NextResponse.json({ success: true });
  }
  if (action === "placeOrder") {
    const productId = Number(body.productId);
    const quantity = Number(body.quantity);
    const customerName = String(body.customerName || "").trim().slice(0, 100);
    const phone = normalizeUaePhone(String(body.phone || "")) || "";
    const address = String(body.address || "").trim().slice(0, 500);
    const pincode = String(body.pincode || "").trim();
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20 || customerName.length < 2 || !phone || !address || !isDubaiArea(pincode)) return error("Enter a menu item and valid customer delivery details.");
    const [product] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!product || !product.inStock) return error("That menu item is no longer available.");
    const [customer] = await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone)).limit(1);
    const subtotal = product.price * quantity;
    const total = subtotal + (subtotal >= FREE_DELIVERY_AED ? 0 : DELIVERY_FEE_AED);
    const [order] = await db.insert(orders).values({ customerId: customer?.id ?? null, customerName, phone, address, pincode, items: [{ id: product.id, name: product.name, price: product.price, quantity, image: product.image }], total }).returning({ id: orders.id });
    return NextResponse.json({ success: true, orderId: order.id, total, customerName });
  }
  if (action === "cateringStatus") {
    const id = Number(body.id);
    const status = String(body.status || "");
    if (!Number.isInteger(id) || !["New", "Contacted", "Confirmed", "Closed"].includes(status)) return error("Invalid catering update");
    await db.update(cateringRequests).set({ status }).where(eq(cateringRequests.id, id));
    return NextResponse.json({ success: true });
  }
  if (action === "orderStatus") {
    const id = Number(body.id);
    const status = String(body.status || "");
    if (!Number.isInteger(id) || !["New", "Processing", "Shipped", "Delivered", "Cancelled"].includes(status)) return error("Invalid order update");
    await db.update(orders).set({ status }).where(eq(orders.id, id));
    return NextResponse.json({ success: true });
  }
  return error("Unknown action");
}
