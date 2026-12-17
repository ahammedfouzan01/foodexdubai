"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ClipboardList, ConciergeBell, LayoutDashboard, LockKeyhole, LogOut, PackageCheck, Truck, UsersRound } from "lucide-react";
import type { InferSelectModel } from "drizzle-orm";
import type { orders, cateringRequests } from "@/db/schema";

type Order = InferSelectModel<typeof orders>;
type Catering = InferSelectModel<typeof cateringRequests>;
type Supervisor = { id: number; name: string; username: string };
type View = "overview" | "orders" | "deliveries" | "catering";
const currency = (amount: number) => `AED ${amount.toLocaleString("en-AE")}`;
const nav = [{ id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "orders", label: "Orders", icon: ClipboardList }, { id: "deliveries", label: "Deliveries", icon: Truck }, { id: "catering", label: "Catering", icon: ConciergeBell }] as const;

export default function SupervisorPortal() {
  const [supervisor, setSupervisor] = useState<Supervisor | null>(null);
  const [ordersList, setOrdersList] = useState<Order[]>([]);
  const [catering, setCatering] = useState<Catering[]>([]);
  const [view, setView] = useState<View>("overview");
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  async function refresh() {
    try {
      const response = await fetch("/api/supervisor", { cache: "no-store" });
      if (!response.ok) { if (response.status === 401) setSupervisor(null); return; }
      const data = await response.json();
      setSupervisor(data.supervisor); setOrdersList(data.orders); setCatering(data.catering);
    } catch { /* retry when connection returns */ }
  }
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 8000); return () => window.clearInterval(timer); }, []);
  async function login(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError("");
    try {
      const response = await fetch("/api/supervisor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", ...credentials }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || "Could not sign in."); return; }
      setCredentials({ username: "", password: "" }); await refresh();
    } catch { setError("Unable to connect. Please try again."); }
    finally { setLoading(false); }
  }
  async function update(action: "orderStatus" | "cateringStatus", id: number, status: string) {
    const response = await fetch("/api/supervisor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id, status }) });
    const data = await response.json();
    setNotice(response.ok ? `${action === "orderStatus" ? "Order" : "Catering request"} #${id} is now ${status}.` : data.error || "Could not update status.");
    if (response.ok) await refresh();
  }
  async function logout() { await fetch("/api/supervisor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) }); setSupervisor(null); setOrdersList([]); setCatering([]); }
  const newOrders = ordersList.filter(order => order.status === "New");
  const deliveries = ordersList.filter(order => ["New", "Processing", "Shipped", "Delivered"].includes(order.status));
  function row(order: Order) { return <div className="supervisor-order-row" key={order.id}><div><strong>Order #{order.id}</strong><small>{new Date(order.createdAt).toLocaleString("en-AE")}</small></div><div><strong>{order.customerName}</strong><small>{order.phone} · {order.pincode}</small><small>{order.address}</small></div><b>{currency(order.total)}</b><select value={order.status} aria-label={`Update order ${order.id}`} onChange={event => update("orderStatus", order.id, event.target.value)}>{["New", "Processing", "Shipped", "Delivered", "Cancelled"].map(status => <option key={status}>{status}</option>)}</select></div>; }
  if (!supervisor) return <div className="supervisor-login-page"><div className="supervisor-login"><img src="/foodex-seal.svg" alt="Foodex logo"/><span>FOODEX OPERATIONS</span><h1>Supervisor sign in</h1><p>Orders and catering, connected to your team. Ask the administrator for your supervisor credentials.</p><form onSubmit={login}><label>Username<input required autoComplete="username" value={credentials.username} onChange={event => setCredentials({ ...credentials, username: event.target.value })} placeholder="Your username"/></label><label>Password<input required type="password" autoComplete="current-password" value={credentials.password} onChange={event => setCredentials({ ...credentials, password: event.target.value })} placeholder="Your password"/></label>{error && <div className="supervisor-error" role="alert">{error}</div>}<button disabled={loading}><LockKeyhole size={17}/>{loading ? "Signing in..." : "Open supervisor portal"} <ArrowRight size={16}/></button></form><Link href="/">← Back to foodex</Link></div></div>;
  return <div className="supervisor-shell"><aside className="supervisor-sidebar"><div className="supervisor-brand"><img src="/foodex-seal.svg" alt="Foodex logo"/><div><strong>foodex</strong><small>SUPERVISOR</small></div></div><span>OPERATIONS</span><nav aria-label="Supervisor navigation">{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => { setView(item.id); setNotice(""); }}><Icon size={19}/>{item.label}{item.id === "orders" && newOrders.length > 0 && <b>{newOrders.length}</b>}</button>; })}</nav><div className="supervisor-bottom"><small>Signed in as {supervisor.name}</small><button onClick={logout}><LogOut size={17}/> Sign out</button></div></aside><main className="supervisor-content"><header><div><span>FOODEX DUBAI · LIVE OPERATIONS</span><h1>{nav.find(item => item.id === view)?.label}</h1><p>Welcome, {supervisor.name}. Your updates are shared with the admin team.</p></div><div className="supervisor-live"><span/> Live · refreshes every 8s</div></header>{notice && <div className="supervisor-notice" role="status"><PackageCheck size={17}/>{notice}</div>}
    {view === "overview" && <><div className="supervisor-stats"><div><span>NEW ORDERS</span><strong>{newOrders.length}</strong></div><div><span>IN DELIVERY</span><strong>{ordersList.filter(order => ["Processing", "Shipped"].includes(order.status)).length}</strong></div><div><span>ALL ORDERS</span><strong>{ordersList.length}</strong></div><div><span>CATERING</span><strong>{catering.filter(request => request.status === "New").length}</strong></div></div><section className="supervisor-panel"><h2>Needs attention</h2>{newOrders.length ? newOrders.slice(0, 5).map(row) : <p>All caught up. New orders will appear here.</p>}<button className="supervisor-view-link" onClick={() => setView("orders")}>See all orders <ArrowRight size={15}/></button></section></>}
    {view === "orders" && <section className="supervisor-panel"><h2>All food orders</h2>{ordersList.length ? ordersList.map(row) : <p>No orders yet.</p>}</section>}
    {view === "deliveries" && <section className="supervisor-panel"><h2>Delivery workflow</h2>{deliveries.length ? deliveries.map(row) : <p>No deliveries to show.</p>}</section>}
    {view === "catering" && <section className="supervisor-panel"><h2>Catering requests</h2>{catering.length ? catering.map(request => <div className="supervisor-catering-row" key={request.id}><div><strong>Request #{request.id} · {request.name}</strong><small>{request.phone} · {request.eventType}</small><small>{request.guests} guests · {request.eventDate}</small>{request.notes && <p>{request.notes}</p>}</div><select aria-label={`Update catering ${request.id}`} value={request.status} onChange={event => update("cateringStatus", request.id, event.target.value)}>{["New", "Contacted", "Confirmed", "Closed"].map(status => <option key={status}>{status}</option>)}</select></div>) : <p>No catering requests yet.</p>}</section>}
    <div className="supervisor-permissions"><UsersRound size={16}/> Supervisor access is limited to order, delivery and catering updates. Sound alerts and product administration are admin-only.</div></main></div>;
}
