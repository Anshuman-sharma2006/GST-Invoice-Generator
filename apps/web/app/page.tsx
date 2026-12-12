"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine, ArrowUpRight, BadgeIndianRupee, Bell, Building2,
  Check, ChevronDown, CirclePlus, ClipboardList, CreditCard, FileText, LayoutDashboard,
  LogOut, Menu, MessageCircle, Package, Search, Settings2, Share2, Users, X,
} from "lucide-react";
import { API_URL, api, money, type Business, type Customer, type Invoice, type Product, type User } from "@/lib/api";

type Summary = { invoiceCount: number; customerCount: number; productCount: number; pendingAmount: number; paidAmount: number };
type Tab = "Overview" | "Invoices" | "Customers" | "Items & services" | "Settings";
const tabs: { name: Tab; icon: typeof LayoutDashboard }[] = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Invoices", icon: FileText },
  { name: "Customers", icon: Users },
  { name: "Items & services", icon: Package },
  { name: "Settings", icon: Settings2 },
];

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [showNew, setShowNew] = useState<"invoice" | "customer" | "product" | "staff" | "">("");
  const [mobileNav, setMobileNav] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const saveInProgress = useRef(false);

  async function loadData() {
    const [me, invoiceRows, customerRows, productRows, totals] = await Promise.all([
      api<{ user: User; business: Business }>("/auth/me"),
      api<Invoice[]>("/invoices"),
      api<Customer[]>("/customers"),
      api<Product[]>("/products"),
      api<Summary>("/summary"),
    ]);
    setUser(me.user);
    setBusiness(me.business);
    setInvoices(invoiceRows);
    setCustomers(customerRows);
    setProducts(productRows);
    setSummary(totals);
  }

  useEffect(() => {
    loadData().catch((reason: unknown) => {
      if (reason instanceof Error && !reason.message.toLowerCase().includes("sign in")) setError(reason.message);
    }).finally(() => setBusy(false));
  }, []);

  async function refresh() {
    setError("");
    try { await loadData(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not refresh data."); }
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
    setBusiness(null);
    setInvoices([]);
    setSummary(null);
  }

  async function saveRecord(path: string, body: unknown, success: string) {
    if (saveInProgress.current) return;
    saveInProgress.current = true;
    setSavingRecord(true);
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
      setShowNew("");
      setToast(success);
      window.setTimeout(() => setToast(""), 3000);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this record.");
    } finally {
      saveInProgress.current = false;
      setSavingRecord(false);
    }
  }

  async function downloadPdf(invoice: Invoice) {
    try {
      const response = await fetch(`${API_URL}/api/invoices/${invoice._id}/pdf`, { credentials: "include" });
      if (!response.ok) throw new Error("Could not download the invoice PDF.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${invoice.invoiceNumber.replaceAll("/", "-")}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download invoice.");
    }
  }

  async function markPayment(invoice: Invoice) {
    const amount = window.prompt(`Amount received so far (invoice total ${money(invoice.grandTotal)}):`, String(invoice.amountPaid));
    if (amount === null) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    try {
      await api(`/invoices/${invoice._id}/payment`, { method: "PATCH", body: JSON.stringify({ amountPaid: value }) });
      setToast("Payment status updated.");
      window.setTimeout(() => setToast(""), 3000);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update payment."); }
  }

  const visibleInvoices = useMemo(() => invoices.filter((invoice) => {
    const customer = typeof invoice.customerId === "object" ? invoice.customerId.name : "";
    const matchesText = `${invoice.invoiceNumber} ${customer}`.toLowerCase().includes(search.toLowerCase());
    return matchesText && (statusFilter === "all" || invoice.status === statusFilter);
  }), [invoices, search, statusFilter]);

  if (busy) return <div className="loading-screen"><div className="brand-mark">L</div><span>Opening your workspace…</span></div>;
  if (!user) return <AuthScreen mode={authMode} setMode={setAuthMode} onSuccess={async () => { setBusy(true); await refresh(); setBusy(false); }} />;

  const createInvoiceButton = <button className="button button-dark" onClick={() => setShowNew("invoice")}><CirclePlus size={17} /> Create invoice</button>;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark">L</div><span>ledgerly</span><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={18} /></button></div>
        <div className="workspace-switch"><div className="workspace-icon"><Building2 size={17} /></div><div className="workspace-label"><strong>{business?.name || "Your business"}</strong><span>Business workspace</span></div><ChevronDown size={15} /></div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="nav-list">{tabs.map(({ name, icon: Icon }) => (
          <button key={name} onClick={() => { setTab(name); setMobileNav(false); }} className={`nav-item ${tab === name ? "nav-active" : ""}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{name}</span>{name === "Invoices" && invoices.length > 0 && <span className="nav-count">{invoices.length}</span>}
          </button>
        ))}</nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-dot"><BadgeIndianRupee size={16} /></div><strong>GST-ready from day one</strong><p>Keep your billing organized and your books clear.</p></div>
          <div className="profile-button"><div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{user.name}</strong><span>{user.role === "owner" ? "Owner" : "Staff"}</span></div><button className="icon-button" title="Sign out" onClick={signOut}><LogOut size={16} /></button></div>
        </div>
      </aside>
      {mobileNav && <button className="mobile-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      <main className="main-area">
        <header className="topbar"><div className="topbar-left"><button className="mobile-menu icon-button" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={20} /></button><div className="breadcrumb">Workspace <span>/</span> <strong>{tab}</strong></div></div><div className="topbar-actions"><span className="secure-tag"><span /> All changes saved</span><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /></button><div className="top-avatar">{user.name.slice(0, 1).toUpperCase()}</div></div></header>
        <div className="page-content">
          {error && <div className="alert" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {tab === "Overview" && <Overview summary={summary} invoices={invoices} onCreate={() => setShowNew("invoice")} onViewAll={() => setTab("Invoices")} onDownload={downloadPdf} />}
          {tab === "Invoices" && <InvoiceList invoices={visibleInvoices} statusFilter={statusFilter} setStatusFilter={setStatusFilter} search={search} setSearch={setSearch} onCreate={() => setShowNew("invoice")} onDownload={downloadPdf} onPayment={markPayment} />}
          {tab === "Customers" && <CustomerList customers={customers} onCreate={() => setShowNew("customer")} />}
          {tab === "Items & services" && <ProductList products={products} onCreate={() => setShowNew("product")} />}
          {tab === "Settings" && <Settings business={business} user={user} onSaved={refresh} onAddStaff={() => setShowNew("staff")} />}
        </div>
      </main>
      {showNew && <Modal title={{ invoice: "Create invoice", customer: "Add a customer", product: "Add an item or service", staff: "Add a team member" }[showNew]} onClose={() => setShowNew("")} busy={savingRecord}>
        {showNew === "invoice" && <InvoiceForm customers={customers} products={products} onCancel={() => setShowNew("")} onSave={(body) => saveRecord("/invoices", body, "Invoice created successfully.")} />}
        {showNew === "customer" && <CustomerForm onCancel={() => setShowNew("")} onSave={(body) => saveRecord("/customers", body, "Customer added.")} />}
        {showNew === "product" && <ProductForm onCancel={() => setShowNew("")} onSave={(body) => saveRecord("/products", body, "Item added to your catalog.")} />}
        {showNew === "staff" && <StaffForm onCancel={() => setShowNew("")} onSave={(body) => saveRecord("/team", body, "Team member added.")} />}
      </Modal>}
      {toast && <div className="toast"><Check size={17} />{toast}</div>}
    </div>
  );
}

function AuthScreen({ mode, setMode, onSuccess }: { mode: "login" | "register"; setMode: (mode: "login" | "register") => void; onSuccess: () => Promise<void> }) {
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function signInAsDemo(role: "owner" | "staff") {
    setFormError("");
    setSubmitting(true);
    const credentials = {
      owner: { email: "owner@ledgerly.demo", password: "DemoPass123!" },
      staff: { email: "staff@ledgerly.demo", password: "DemoPass123!" },
    }[role];
    try {
      await api("/auth/login", { method: "POST", body: JSON.stringify(credentials) });
      await onSuccess();
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Could not open the demo account.");
    } finally {
      setSubmitting(false);
    }
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError(""); setSubmitting(true);
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify(data) });
      await onSuccess();
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Could not sign in."); }
    finally { setSubmitting(false); }
  }
  return <div className="auth-page">
    <div className="auth-story"><div className="brand brand-light"><div className="brand-mark">L</div><span>ledgerly</span></div>
      <div className="story-content"><div className="eyebrow"><span /> MADE FOR YOUR NEXT CHAPTER</div><h1>Good business<br />starts with <em>clarity.</em></h1><p>Simple GST invoicing that gives you more time to focus on what you do best.</p>
        <div className="story-receipt"><div className="receipt-head"><span>PAYMENT RECEIVED</span><Check size={16} /></div><strong>₹ 24,780.00</strong><span>Invoice #INV/2026-27/0008</span><div className="receipt-line"><i /><i /><i /></div><div className="receipt-footer"><span>Customer payment</span><span>Just now</span></div></div>
      </div><span className="auth-footnote">Thoughtfully built for Indian small businesses.</span>
    </div>
    <div className="auth-panel"><div className="auth-form-wrap"><div className="mobile-brand brand"><div className="brand-mark">L</div><span>ledgerly</span></div>
      <span className="form-kicker">{mode === "login" ? "WELCOME BACK" : "GET STARTED"}</span><h2>{mode === "login" ? "Sign in to your account" : "Create your workspace"}</h2><p className="form-intro">{mode === "login" ? "Your business, right where you left it." : "A clearer way to manage your business billing."}</p>
      {formError && <div className="alert">{formError}</div>}
      <form className="stack-form" onSubmit={submit}>
        {mode === "register" && <><Field label="Your name" name="name" placeholder="e.g. Aanya Mehta" required /><Field label="Business name" name="businessName" placeholder="e.g. Sunday Studio" required /></>}
        <Field label="Email address" name="email" placeholder="you@company.com" type="email" required />
        <Field label="Password" name="password" placeholder="At least 10 characters" type="password" minLength={mode === "register" ? 10 : 1} required />
        {mode === "register" && <><Field label="Business state" name="state" placeholder="e.g. Maharashtra" required /><Field label="GSTIN (optional)" name="gstin" placeholder="27ABCDE1234F1Z5" /></>}
        <button className="button button-dark auth-submit" disabled={submitting}>{submitting ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}<ArrowUpRight size={17} /></button>
      </form>
      {mode === "login" && <div className="demo-access">
        <div className="demo-heading"><span /> TRY A DEMO ACCOUNT <span /></div>
        <div className="demo-buttons">
          <button type="button" className="demo-button" disabled={submitting} onClick={() => signInAsDemo("owner")}><Building2 size={16} /><span>Demo as Owner</span><ArrowUpRight size={14} /></button>
          <button type="button" className="demo-button" disabled={submitting} onClick={() => signInAsDemo("staff")}><Users size={16} /><span>Demo as Staff</span><ArrowUpRight size={14} /></button>
        </div>
        <p>Uses fictional sample business data.</p>
      </div>}
      <p className="auth-switch">{mode === "login" ? "New to Ledgerly?" : "Already have an account?"} <button onClick={() => { setFormError(""); setMode(mode === "login" ? "register" : "login"); }}>{mode === "login" ? "Create an account" : "Sign in"}</button></p>
      <div className="auth-trust"><span><Check size={14} /> Your data stays yours</span><span><Check size={14} /> Built for GST billing</span></div>
    </div></div>
  </div>;
}

function Overview({ summary, invoices, onCreate, onViewAll, onDownload }: { summary: Summary | null; invoices: Invoice[]; onCreate: () => void; onViewAll: () => void; onDownload: (invoice: Invoice) => void }) {
  const recent = invoices.slice(0, 5);
  return <><div className="page-heading"><div><div className="eyebrow">YOUR BUSINESS AT A GLANCE</div><h1>Good morning<span className="heading-period">.</span></h1><p>Here&apos;s what&apos;s happening with your business today.</p></div>{onCreate && <div className="heading-action"><button className="button button-dark" onClick={onCreate}><CirclePlus size={17} /> Create invoice</button></div>}</div>
    <div className="stats-grid">
      <StatCard label="Total invoices" value={String(summary?.invoiceCount ?? 0)} note="All time" icon={<FileText size={17} />} trend="Your billing history" />
      <StatCard label="Pending payments" value={money(summary?.pendingAmount ?? 0)} note="Still to collect" icon={<CreditCard size={17} />} trend="Across unpaid invoices" emphasis />
      <StatCard label="Payments received" value={money(summary?.paidAmount ?? 0)} note="Collected so far" icon={<BadgeIndianRupee size={17} />} trend="All recorded payments" />
      <StatCard label="Customers" value={String(summary?.customerCount ?? 0)} note="In your directory" icon={<Users size={17} />} trend={`${summary?.productCount ?? 0} items & services`} />
    </div>
    <section className="content-card"><div className="section-head"><div><h2>Recent invoices</h2><p>Your latest billing activity</p></div><button className="text-button" onClick={onViewAll}>View all invoices <ArrowUpRight size={15} /></button></div>
      {recent.length ? <InvoiceTable invoices={recent} onDownload={onDownload} compact /> : <EmptyState icon={<ClipboardList size={23} />} title="Your first invoice is waiting" text="Add a customer and create an invoice to get your billing moving." action={<button className="button button-outline" onClick={onCreate}><CirclePlus size={16} /> Create your first invoice</button>} />}
    </section>
    <div className="bottom-note"><div className="note-icon"><BadgeIndianRupee size={19} /></div><div><strong>A little more clarity, every day.</strong><p>Keep your customer details and GST rates up to date for smoother billing.</p></div><ArrowUpRight size={17} /></div>
  </>;
}

function StatCard({ label, value, note, icon, trend, emphasis = false }: { label: string; value: string; note: string; icon: React.ReactNode; trend: string; emphasis?: boolean }) {
  return <article className={`stat-card ${emphasis ? "stat-emphasis" : ""}`}><div className="stat-top"><span>{label}</span><div className="stat-icon">{icon}</div></div><strong className="stat-value">{value}</strong><div className="stat-bottom"><span>{note}</span><span className="stat-trend">{trend}</span></div></article>;
}

function InvoiceList({ invoices, statusFilter, setStatusFilter, search, setSearch, onCreate, onDownload, onPayment }: { invoices: Invoice[]; statusFilter: string; setStatusFilter: (status: string) => void; search: string; setSearch: (search: string) => void; onCreate: () => void; onDownload: (invoice: Invoice) => void; onPayment: (invoice: Invoice) => void }) {
  return <><div className="page-heading"><div><div className="eyebrow">BILLING & COLLECTIONS</div><h1>Your invoices<span className="heading-period">.</span></h1><p>Every invoice, payment and pending balance in one place.</p></div><button className="button button-dark" onClick={onCreate}><CirclePlus size={17} /> Create invoice</button></div>
    <section className="content-card invoice-list-card"><div className="toolbar"><div className="filter-tabs">{[["all", "All"], ["unpaid", "Unpaid"], ["partly_paid", "Partly paid"], ["paid", "Paid"]].map(([value, label]) => <button key={value} onClick={() => setStatusFilter(value)} className={statusFilter === value ? "filter-active" : ""}>{label}</button>)}</div><label className="search-box"><Search size={16} /><input placeholder="Search invoices" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
      {invoices.length ? <InvoiceTable invoices={invoices} onDownload={onDownload} onPayment={onPayment} /> : <EmptyState icon={<Search size={23} />} title="No invoices found" text="Try another search or create a new invoice." action={<button className="button button-outline" onClick={onCreate}><CirclePlus size={16} /> Create invoice</button>} />}
    </section>
  </>;
}

function InvoiceTable({ invoices, onDownload, onPayment, compact = false }: { invoices: Invoice[]; onDownload: (invoice: Invoice) => void; onPayment?: (invoice: Invoice) => void; compact?: boolean }) {
  return <div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>CUSTOMER</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{invoices.map((invoice) => {
    const customer = typeof invoice.customerId === "object" ? invoice.customerId : null;
    return <tr key={invoice._id}><td><strong className="invoice-no">{invoice.invoiceNumber}</strong><span className="cell-caption">{invoice.items.length} {invoice.items.length === 1 ? "item" : "items"}</span></td><td><strong>{customer?.name ?? "Customer"}</strong>{customer?.state && <span className="cell-caption">{customer.state}</span>}</td><td>{new Date(invoice.invoiceDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td><td><strong>{money(invoice.grandTotal)}</strong>{invoice.amountPaid > 0 && <span className="cell-caption">Paid {money(invoice.amountPaid)}</span>}</td><td><Status status={invoice.status} /></td><td><div className="row-actions"><button title="Download invoice PDF" onClick={() => onDownload(invoice)} className="icon-button"><ArrowDownToLine size={16} /></button>{!compact && onPayment && invoice.status !== "paid" && <button title="Record payment" onClick={() => onPayment(invoice)} className="icon-button"><CreditCard size={16} /></button>}<button title="Copy invoice link" onClick={() => { const url = `${window.location.origin}/share/${invoice.shareToken}`; void navigator.clipboard.writeText(url); window.alert("Shareable invoice link copied."); }} className="icon-button"><Share2 size={16} /></button><button title="Share on WhatsApp" onClick={() => { const url = `${window.location.origin}/share/${invoice.shareToken}`; const text = `Invoice ${invoice.invoiceNumber}: ${url}`; window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer"); }} className="icon-button"><MessageCircle size={16} /></button></div></td></tr>;
  })}</tbody></table></div>;
}

function CustomerList({ customers, onCreate }: { customers: Customer[]; onCreate: () => void }) {
  return <><div className="page-heading"><div><div className="eyebrow">PEOPLE YOU WORK WITH</div><h1>Customers<span className="heading-period">.</span></h1><p>A tidy home for the people behind your business.</p></div><button className="button button-dark" onClick={onCreate}><CirclePlus size={17} /> Add customer</button></div><section className="content-card"><div className="section-head"><div><h2>Customer directory</h2><p>{customers.length} {customers.length === 1 ? "customer" : "customers"}</p></div></div>{customers.length ? <div className="table-scroll"><table><thead><tr><th>CUSTOMER</th><th>GSTIN</th><th>STATE</th><th>CONTACT</th></tr></thead><tbody>{customers.map((customer) => <tr key={customer._id}><td><strong>{customer.name}</strong><span className="cell-caption">{customer.address || "No address added"}</span></td><td>{customer.gstin || <span className="muted">Unregistered</span>}</td><td>{customer.state}</td><td>{customer.email || customer.phone || <span className="muted">—</span>}</td></tr>)}</tbody></table></div> : <EmptyState icon={<Users size={22} />} title="Your customer list starts here" text="Save customer GSTIN and state once, then add them to invoices in seconds." action={<button className="button button-outline" onClick={onCreate}><CirclePlus size={16} /> Add your first customer</button>} />}</section></>;
}

function ProductList({ products, onCreate }: { products: Product[]; onCreate: () => void }) {
  return <><div className="page-heading"><div><div className="eyebrow">YOUR CATALOG</div><h1>Items & services<span className="heading-period">.</span></h1><p>Set up HSN/SAC and GST once. Add them to invoices in a click.</p></div><button className="button button-dark" onClick={onCreate}><CirclePlus size={17} /> Add item</button></div><section className="content-card"><div className="section-head"><div><h2>Product & service catalog</h2><p>{products.length} saved items</p></div></div>{products.length ? <div className="table-scroll"><table><thead><tr><th>ITEM</th><th>HSN / SAC</th><th>GST RATE</th><th>UNIT PRICE</th></tr></thead><tbody>{products.map((product) => <tr key={product._id}><td><strong>{product.name}</strong><span className="cell-caption">{product.description || `Per ${product.unit}`}</span></td><td>{product.hsnSac}</td><td>{product.gstRate}%</td><td><strong>{money(product.unitPrice)}</strong></td></tr>)}</tbody></table></div> : <EmptyState icon={<Package size={22} />} title="Build your item catalog" text="Add products and services with their HSN/SAC codes and GST rates." action={<button className="button button-outline" onClick={onCreate}><CirclePlus size={16} /> Add your first item</button>} />}</section></>;
}

function Settings({ business, user, onSaved, onAddStaff }: { business: Business | null; user: User; onSaved: () => Promise<void>; onAddStaff: () => void }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    try { await api("/business", { method: "PATCH", body: JSON.stringify(data) }); setMessage("Business profile saved."); await onSaved(); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : "Could not save profile."); }
    finally { setSaving(false); }
  }
  return <><div className="page-heading"><div><div className="eyebrow">MAKE IT YOURS</div><h1>Settings<span className="heading-period">.</span></h1><p>Your business details appear on every invoice you send.</p></div></div><section className="content-card settings-card"><div className="section-head"><div><h2>Business profile</h2><p>Keep your tax details ready for every invoice.</p></div><div className="role-pill">{user.role === "owner" ? "OWNER ACCESS" : "STAFF ACCESS"}</div></div>{message && <div className="alert">{message}</div>}<form onSubmit={submit} className="settings-form"><Field label="Business name" name="name" defaultValue={business?.name} required disabled={user.role !== "owner"} /><Field label="GSTIN" name="gstin" defaultValue={business?.gstin} placeholder="Optional" disabled={user.role !== "owner"} /><Field label="State" name="state" defaultValue={business?.state} required disabled={user.role !== "owner"} /><Field label="Logo URL" name="logoUrl" defaultValue={business?.logoUrl} placeholder="https://…" disabled={user.role !== "owner"} /><div className="form-actions"><span>Changes are visible on newly generated invoices.</span>{user.role === "owner" && <button className="button button-dark" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>}</div></form></section>{user.role === "owner" && <section className="content-card team-card"><div className="section-head"><div><h2>Team access</h2><p>Give staff their own login for day-to-day billing.</p></div><button className="button button-outline" onClick={onAddStaff}><Users size={16} /> Add staff member</button></div><div className="team-row"><div className="avatar">{user.name.slice(0, 1).toUpperCase()}</div><div><strong>{user.name}</strong><span>{user.email}</span></div><span className="team-owner">Owner</span></div></section>}</>;
}

function Status({ status }: { status: Invoice["status"] }) {
  const label = status === "partly_paid" ? "Partly paid" : status === "paid" ? "Paid" : "Unpaid";
  return <span className={`status status-${status}`}><i />{label}</span>;
}

function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function Modal({ title, children, onClose, busy }: { title: string; children: React.ReactNode; onClose: () => void; busy: boolean }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (!busy && event.target === event.currentTarget) onClose(); }}><section className={`modal ${busy ? "modal-busy" : ""}`}><div className="modal-header"><div><span className="eyebrow">WORKSPACE</span><h2>{title}</h2></div><button className="icon-button" onClick={onClose} disabled={busy} aria-label="Close dialog"><X size={19} /></button></div>{children}</section></div>;
}

function Field({ label, name, placeholder, type = "text", required = false, defaultValue, minLength, disabled = false }: { label: string; name: string; placeholder?: string; type?: string; required?: boolean; defaultValue?: string | number; minLength?: number; disabled?: boolean }) {
  return <label className="field"><span>{label}{required && <b> *</b>}</span><input name={name} type={type} placeholder={placeholder} required={required} defaultValue={defaultValue} minLength={minLength} disabled={disabled} /></label>;
}

function CustomerForm({ onSave, onCancel }: { onSave: (body: unknown) => Promise<void>; onCancel: () => void }) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget).entries()); await onSave(data);
  }
  return <form className="stack-form modal-form" onSubmit={submit}><Field label="Customer name" name="name" placeholder="Business or person" required /><Field label="Email address" name="email" placeholder="Optional" type="email" /><Field label="Phone" name="phone" placeholder="+91 98765 43210" /><Field label="GSTIN" name="gstin" placeholder="Optional" /><Field label="State" name="state" placeholder="e.g. Karnataka" required /><label className="field"><span>Billing address</span><textarea name="address" placeholder="Street, city, PIN code" rows={2} /></label><FormActions onCancel={onCancel} /></form>;
}

function ProductForm({ onSave, onCancel }: { onSave: (body: unknown) => Promise<void>; onCancel: () => void }) {
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const raw = Object.fromEntries(new FormData(event.currentTarget).entries());
    await onSave({ ...raw, unitPrice: Number(raw.unitPrice), gstRate: Number(raw.gstRate) });
  }
  return <form className="stack-form modal-form" onSubmit={submit}><Field label="Name" name="name" placeholder="Product or service name" required /><Field label="Description" name="description" placeholder="A short optional description" /><div className="form-grid"><Field label="HSN / SAC code" name="hsnSac" placeholder="e.g. 998314" required /><label className="field"><span>GST rate *</span><select name="gstRate" required defaultValue="18"><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></label></div><div className="form-grid"><Field label="Unit price (₹)" name="unitPrice" type="number" placeholder="0.00" required /><Field label="Unit" name="unit" placeholder="unit, hour, item" defaultValue="unit" /></div><FormActions onCancel={onCancel} /></form>;
}

function StaffForm({ onSave, onCancel }: { onSave: (body: unknown) => Promise<void>; onCancel: () => void }) {
  async function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); await onSave(Object.fromEntries(new FormData(event.currentTarget).entries())); }
  return <form className="stack-form modal-form" onSubmit={submit}><p className="form-hint">Staff can create invoices and manage customer records. Use a unique email address.</p><Field label="Full name" name="name" placeholder="Team member name" required /><Field label="Email address" name="email" type="email" placeholder="staff@company.com" required /><Field label="Temporary password" name="password" type="password" placeholder="At least 10 characters" minLength={10} required /><FormActions onCancel={onCancel} />
  </form>;
}

function InvoiceForm({ customers, products, onSave, onCancel }: { customers: Customer[]; products: Product[]; onSave: (body: unknown) => Promise<void>; onCancel: () => void }) {
  const [selectedProduct, setSelectedProduct] = useState("");
  const [lines, setLines] = useState<Array<{ productId: string; description: string; hsnSac: string; quantity: number; unitPrice: number; gstRate: number }>>([]);
  const [customerId, setCustomerId] = useState("");
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [formError, setFormError] = useState("");
  const chosenCustomer = customers.find((customer) => customer._id === customerId);
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice * (1 + line.gstRate / 100), 0);
  function addLine() {
    const product = products.find((item) => item._id === selectedProduct);
    if (!product) return;
    setLines((current) => [...current, { productId: product._id, description: product.name, hsnSac: product.hsnSac, quantity: 1, unitPrice: product.unitPrice, gstRate: product.gstRate }]);
    setSelectedProduct("");
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError("");
    if (!customerId) { setFormError("Choose a customer before creating the invoice."); return; }
    if (!lines.length) { setFormError("Add at least one product or service."); return; }
    const data = Object.fromEntries(new FormData(event.currentTarget).entries());
    await onSave({
      customerId,
      invoiceDate: new Date(`${data.invoiceDate}T12:00:00`).toISOString(),
      ...(dueDate ? { dueDate: new Date(`${dueDate}T12:00:00`).toISOString() } : {}),
      notes,
      items: lines.map(({ productId, ...line }) => ({ productId, ...line })),
    });
  }
  return <form className="stack-form modal-form invoice-form" onSubmit={submit}>
    {formError && <div className="alert">{formError}</div>}
    <div className="form-grid"><label className="field"><span>Customer *</span><select required value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Select a customer</option>{customers.map((customer) => <option key={customer._id} value={customer._id}>{customer.name} · {customer.state}</option>)}</select></label><Field label="Invoice date" name="invoiceDate" type="date" defaultValue={today} required /></div>
    <label className="field"><span>Due date (optional)</span><input name="dueDate" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
    <div className="line-items-heading"><div><strong>Line items</strong><span>GST is calculated automatically</span></div><span>{lines.length} added</span></div>
    {lines.map((line, index) => <div className="invoice-line" key={`${line.productId}-${index}`}><div className="invoice-line-name"><strong>{line.description}</strong><span>{line.hsnSac} · {line.gstRate}% GST</span></div><label className="mini-field"><span>Qty</span><input type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => setLines((items) => items.map((item, i) => i === index ? { ...item, quantity: Number(event.target.value) } : item))} /></label><span className="line-total">{money(line.quantity * line.unitPrice * (1 + line.gstRate / 100))}</span><button type="button" className="icon-button remove-line" onClick={() => setLines((items) => items.filter((_, i) => i !== index))} aria-label="Remove item"><X size={15} /></button></div>)}
    <div className="add-line-row"><select value={selectedProduct} onChange={(event) => setSelectedProduct(event.target.value)}><option value="">Choose a product or service</option>{products.map((product) => <option key={product._id} value={product._id}>{product.name} · {money(product.unitPrice)}</option>)}</select><button type="button" className="button button-outline" disabled={!selectedProduct} onClick={addLine}><CirclePlus size={15} /> Add line</button></div>
    {!products.length && <p className="form-hint">Add a product or service in your catalog before creating an invoice.</p>}
    <label className="field"><span>Notes (optional)</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="Payment terms or a thank you note" /></label>
    <div className="invoice-totals"><div><span>Taxable amount</span><strong>{money(subtotal)}</strong></div><div><span>{chosenCustomer ? `GST · ${chosenCustomer.state}` : "GST"}</span><strong>{money(total - subtotal)}</strong></div><div className="invoice-grand"><span>Total due</span><strong>{money(total)}</strong></div></div>
    <FormActions onCancel={onCancel} submitLabel="Create invoice" />
  </form>;
}

function FormActions({ onCancel, submitLabel = "Save" }: { onCancel: () => void; submitLabel?: string }) {
  return <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onCancel}>Cancel</button><button type="submit" className="button button-dark">{submitLabel}<ArrowUpRight size={16} /></button></div>;
}
