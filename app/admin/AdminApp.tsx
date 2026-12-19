"use client";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";

type OrderRow = {
  id: string; order_code: string; email: string; status: string; amount_paise: number;
  customer_utr: string | null; paid_clicked_at: string | null; decided_at: string | null;
  reject_reason: string | null; created_at: string;
  payments: { txn_reference: string } | { txn_reference: string }[] | null;
  email_deliveries: { status: string; error: string | null; attempts: number } | { status: string; error: string | null; attempts: number }[] | null;
};
type Stats = { pending: number; approved: number; rejected: number; sales: number; revenueRupees: number; customers: number };

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);
const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { window.location.href = "/admin/login"; }
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

const STATUS_STYLE: Record<string, string> = {
  PAYMENT_PENDING: "bg-brand-yellow/15 text-brand-yellow",
  PAYMENT_SUCCESSFUL: "bg-brand-mint/15 text-brand-mint",
  REJECTED: "bg-brand-coral/15 text-brand-coral",
  CREATED: "bg-slate-500/15 text-slate-300",
};
const Badge = ({ s }: { s: string }) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[s] ?? ""}`}>{s.replace("_", " ")}</span>;

async function uploadFile(kind: "pdf" | "cover" | "qr", file: File): Promise<string> {
  const { bucket, path, token } = await api("/api/admin/upload-url", "POST", { kind, contentType: file.type });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { error } = await sb.storage.from(bucket).uploadToSignedUrl(path, token, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}

// ───────────────────────── Orders ─────────────────────────
function OrderCard({ o, onChanged }: { o: OrderRow; onChanged: () => void }) {
  const [open, setOpen] = useState(o.status === "PAYMENT_PENDING");
  const [txn, setTxn] = useState("");
  const [amount, setAmount] = useState("99");
  const [checked, setChecked] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pay = one(o.payments);
  const mail = one(o.email_deliveries);

  async function run(fn: () => Promise<string>) {
    setBusy(true); setMsg(null);
    try { setMsg({ ok: true, text: await fn() }); onChanged(); } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed" }); }
    setBusy(false);
  }
  const approve = () => run(async () => {
    const r = await api(`/api/admin/orders/${o.id}/approve`, "POST", { txnReference: txn, amountRupees: Number(amount), confirmed: checked });
    return r.emailSent ? "Approved. PDF unlocked and confirmation email sent." : `Approved and PDF unlocked, but the email failed: ${r.emailError}. Use “Retry email”.`;
  });
  const reject = () => run(async () => { await api(`/api/admin/orders/${o.id}/reject`, "POST", { reason }); return "Order rejected."; });
  const resend = () => run(async () => { const r = await api(`/api/admin/orders/${o.id}/resend-email`, "POST"); return r.emailSent ? "Email sent." : `Email failed: ${r.emailError}`; });

  return (
    <div className="card overflow-hidden">
      <button className="flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div><div className="font-display font-extrabold text-white">{o.order_code}</div><div className="text-sm text-slate-400">{o.email}</div></div>
        <div className="flex items-center gap-3"><span className="text-xs text-slate-500">{fmt(o.created_at)}</span><Badge s={o.status} /></div>
      </button>
      {open && (
        <div className="space-y-4 border-t border-ink-600 px-5 py-4 text-sm">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <div><dt className="text-slate-500">Amount expected</dt><dd className="font-bold text-white">₹{o.amount_paise / 100}</dd></div>
            <div><dt className="text-slate-500">Clicked “I HAVE PAID”</dt><dd className="text-slate-200">{fmt(o.paid_clicked_at)}</dd></div>
            <div><dt className="text-slate-500">Customer-entered reference (unverified)</dt><dd className="break-all text-slate-200">{o.customer_utr || "—"}</dd></div>
            <div><dt className="text-slate-500">Verified transaction reference</dt><dd className="break-all font-bold text-white">{pay?.txn_reference || "—"}</dd></div>
            <div><dt className="text-slate-500">Decided</dt><dd className="text-slate-200">{fmt(o.decided_at)}</dd></div>
            <div><dt className="text-slate-500">Confirmation email</dt><dd className="text-slate-200">{mail ? `${mail.status}${mail.attempts ? ` (${mail.attempts} attempt${mail.attempts > 1 ? "s" : ""})` : ""}` : "—"}{mail?.error ? <span className="block text-xs text-brand-coral">{mail.error}</span> : null}</dd></div>
            {o.reject_reason && <div className="sm:col-span-2"><dt className="text-slate-500">Rejection reason</dt><dd className="text-slate-200">{o.reject_reason}</dd></div>}
          </dl>

          {o.status === "PAYMENT_PENDING" && (
            <div className="space-y-4 rounded-2xl bg-ink-900 p-4">
              <p className="text-slate-300">Open FamApp → transaction history. Find a <b className="text-brand-yellow">₹99.00 credit</b> that matches this order (time, note “{o.order_code}”, or the reference above). Never approve from a screenshot.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className="label">Transaction reference from FamApp</label><input className="input" value={txn} onChange={(e) => setTxn(e.target.value)} placeholder="UPI ref / UTR (min 6 chars)" /></div>
                <div><label className="label">Amount actually received (₹)</label><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
              </div>
              <label className="flex cursor-pointer items-start gap-3 text-slate-300"><input type="checkbox" className="mt-1 accent-yellow-400" checked={checked} onChange={(e) => setChecked(e.target.checked)} /><span>I checked my FamApp history and received exactly ₹99 for this order.</span></label>
              <div className="flex flex-wrap gap-3">
                <button className="btn-primary !py-2.5 !text-base" disabled={busy || !checked || txn.trim().length < 6 || Number(amount) !== 99} onClick={approve}>Approve & unlock</button>
              </div>
              <div className="flex flex-wrap items-end gap-3 border-t border-ink-600 pt-4">
                <div className="min-w-[200px] flex-1"><label className="label">Reject reason (shown to customer)</label><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. No ₹99 payment found" /></div>
                <button className="btn-ghost !border-brand-coral/60 !text-brand-coral" disabled={busy || reason.trim().length < 3} onClick={reject}>Reject</button>
              </div>
            </div>
          )}
          {o.status === "PAYMENT_SUCCESSFUL" && mail && mail.status !== "sent" && <button className="btn-ghost" disabled={busy} onClick={resend}>Retry confirmation email</button>}
          {msg && <p role="status" className={msg.ok ? "text-brand-mint" : "text-brand-coral"}>{msg.text}</p>}
        </div>
      )}
    </div>
  );
}

function Orders() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams(); if (status) params.set("status", status); if (q) params.set("q", q);
      const [o, s] = await Promise.all([api(`/api/admin/orders?${params}`), api("/api/admin/stats")]);
      setOrders(o.orders); setStats(s); setErr("");
    } catch (e) { setErr(e instanceof Error ? e.message : "Failed to load"); }
  }, [status, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const cards: [string, string | number][] = stats
    ? [["Successful sales", stats.sales], ["Revenue", `₹${stats.revenueRupees}`], ["Pending", stats.pending], ["Approved", stats.approved], ["Rejected", stats.rejected], ["Customers", stats.customers]]
    : [];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {cards.map(([k, v]) => (<div key={k} className="card p-4"><div className="text-xs text-slate-400">{k}</div><div className="mt-1 font-display text-2xl font-extrabold text-white">{v}</div></div>))}
      </div>
      <div className="flex flex-wrap gap-3">
        <input className="input max-w-xs" placeholder="Search email or order ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-[220px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option><option value="PAYMENT_PENDING">Pending</option><option value="PAYMENT_SUCCESSFUL">Approved</option><option value="REJECTED">Rejected</option><option value="CREATED">Awaiting payment</option>
        </select>
        <button className="btn-ghost" onClick={load}>↻ Refresh</button>
      </div>
      {err && <p className="text-brand-coral">{err}</p>}
      <div className="space-y-3">
        {orders.map((o) => <OrderCard key={o.id} o={o} onChanged={load} />)}
        {!orders.length && <p className="py-10 text-center text-slate-500">No orders yet.</p>}
      </div>
    </div>
  );
}

// ───────────────────────── Product ─────────────────────────
function FilePick({ label, accept, file, setFile, current }: { label: string; accept: string; file: File | null; setFile: (f: File | null) => void; current?: string }) {
  return (
    <div><label className="label">{label}</label>
      <input type="file" accept={accept} className="input !p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-violet file:px-3 file:py-1.5 file:font-semibold file:text-white" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <p className="mt-1 text-xs text-slate-500">{file ? `Selected: ${file.name}` : current ? `Current: ${current}` : "Nothing uploaded yet"}</p></div>
  );
}

function Product() {
  const [f, setF] = useState({ title: "", tagline: "", description: "", features: "", includes: "" });
  const [pdf, setPdf] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [cur, setCur] = useState<{ pdf?: string; cover?: string }>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api("/api/admin/product").then(({ product: p }) => {
    if (!p) return;
    setF({ title: p.title, tagline: p.tagline, description: p.description, features: (p.features ?? []).join("\n"), includes: (p.includes ?? []).join("\n") });
    setCur({ pdf: p.pdf_path, cover: p.cover_path });
  }).catch(() => {}); }, []);

  const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  async function save() {
    setBusy(true); setMsg(null);
    try {
      const body: Record<string, unknown> = { title: f.title, tagline: f.tagline, description: f.description, features: lines(f.features), includes: lines(f.includes) };
      if (pdf) body.pdfPath = await uploadFile("pdf", pdf);
      if (cover) body.coverPath = await uploadFile("cover", cover);
      await api("/api/admin/product", "PUT", body);
      setMsg({ ok: true, text: "Saved." }); setPdf(null); setCover(null);
      const { product: p } = await api("/api/admin/product"); setCur({ pdf: p.pdf_path, cover: p.cover_path });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed" }); }
    setBusy(false);
  }
  return (
    <div className="card max-w-3xl space-y-4 p-6">
      <div><label className="label">PDF title</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div><label className="label">Short tagline</label><input className="input" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></div>
      <div><label className="label">Description</label><textarea className="input min-h-[120px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      <div><label className="label">Features / benefits (one per line)</label><textarea className="input min-h-[120px]" value={f.features} onChange={(e) => setF({ ...f, features: e.target.value })} /></div>
      <div><label className="label">What’s included (one per line)</label><textarea className="input min-h-[120px]" value={f.includes} onChange={(e) => setF({ ...f, includes: e.target.value })} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FilePick label="Upload / replace PDF (private)" accept="application/pdf" file={pdf} setFile={setPdf} current={cur.pdf} />
        <FilePick label="Upload / replace cover image" accept="image/png,image/jpeg,image/webp" file={cover} setFile={setCover} current={cur.cover} />
      </div>
      <p className="text-sm text-slate-400">Price: <b className="text-brand-yellow">₹99</b> (fixed, enforced by the database).</p>
      <button className="btn-primary !text-base" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save product"}</button>
      {msg && <p role="status" className={msg.ok ? "text-brand-mint" : "text-brand-coral"}>{msg.text}</p>}
    </div>
  );
}

// ───────────────────────── Payment settings ─────────────────────────
function PaymentSettings() {
  const [upi, setUpi] = useState("");
  const [payee, setPayee] = useState("");
  const [qr, setQr] = useState<File | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const loadIt = () => api("/api/admin/payment").then(({ settings: s }) => { if (s) { setUpi(s.upi_id); setPayee(s.payee_name); setQrUrl(s.qrUrl); } });
  useEffect(() => { loadIt().catch(() => {}); }, []);

  async function save() {
    setBusy(true); setMsg(null);
    try {
      const body: Record<string, unknown> = { upiId: upi, payeeName: payee };
      if (qr) body.qrPath = await uploadFile("qr", qr);
      await api("/api/admin/payment", "PUT", body);
      setQr(null); await loadIt(); setMsg({ ok: true, text: "Saved." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Failed" }); }
    setBusy(false);
  }
  return (
    <div className="card max-w-xl space-y-4 p-6">
      <div><label className="label">Your UPI ID</label><input className="input" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@fam" /></div>
      <div><label className="label">Name shown to customers</label><input className="input" value={payee} onChange={(e) => setPayee(e.target.value)} /></div>
      <FilePick label="Upload / replace FamApp QR image" accept="image/png,image/jpeg,image/webp" file={qr} setFile={setQr} />
      {qrUrl && (/* eslint-disable-next-line @next/next/no-img-element */ <img src={qrUrl} alt="Current QR" className="w-48 rounded-xl bg-white" />)}
      <p className="text-sm text-slate-400">Price shown to customers: <b className="text-brand-yellow">₹99</b> (fixed).</p>
      <button className="btn-primary !text-base" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save payment settings"}</button>
      {msg && <p role="status" className={msg.ok ? "text-brand-mint" : "text-brand-coral"}>{msg.text}</p>}
    </div>
  );
}

// ───────────────────────── Shell ─────────────────────────
export function AdminApp({ email }: { email: string }) {
  const [tab, setTab] = useState<"orders" | "product" | "payment">("orders");
  const tabs: [typeof tab, string][] = [["orders", "Orders & overview"], ["product", "Product"], ["payment", "Payment settings"]];
  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-extrabold text-white">Admin dashboard</h1>
        <div className="flex items-center gap-3 text-sm text-slate-400">{email}
          <button className="btn-ghost" onClick={async () => { await api("/api/admin/logout", "POST"); window.location.href = "/admin/login"; }}>Sign out</button></div>
      </header>
      <nav className="mb-6 flex gap-2 overflow-x-auto" aria-label="Admin sections">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${tab === k ? "bg-brand-yellow text-ink-800" : "bg-ink-800 text-slate-300 hover:bg-ink-700"}`}>{label}</button>
        ))}
      </nav>
      {tab === "orders" && <Orders />}
      {tab === "product" && <Product />}
      {tab === "payment" && <PaymentSettings />}
    </div>
  );
}
