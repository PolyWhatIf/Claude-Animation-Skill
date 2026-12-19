"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Status = "CREATED" | "PAYMENT_PENDING" | "PAYMENT_SUCCESSFUL" | "REJECTED";
type Info = { code: string; status: Status; amountRupees: number; email: string; rejectReason: string | null };
type Payment = { upiId: string; payeeName: string; qrUrl: string | null };

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost !px-3 !py-1.5 text-xs"
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch {}
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}

export function OrderClient({ code, payment, title, supportEmail }: { code: string; payment: Payment; title: string; supportEmail: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [utr, setUtr] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Token arrives in the URL (?t=...) from checkout or from the confirmation email.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("t");
    let t = fromUrl;
    if (!t) { try { t = localStorage.getItem(`order:${code}`); } catch {} }
    if (!t) { setState("missing"); return; }
    if (fromUrl) { try { localStorage.setItem(`order:${code}`, fromUrl); } catch {} }
    setToken(t);
  }, [code]);

  const load = useCallback(async (t: string) => {
    try {
      const res = await fetch(`/api/orders/${code}/status?t=${encodeURIComponent(t)}`, { cache: "no-store" });
      if (!res.ok) { setState(res.status === 404 ? "missing" : "ready"); return; }
      setInfo(await res.json());
      setState("ready");
    } catch { /* keep trying on next poll */ }
  }, [code]);

  useEffect(() => { if (token) load(token); }, [token, load]);

  // Poll while we're waiting for the admin's decision.
  useEffect(() => {
    if (!token || !info) return;
    if (info.status === "PAYMENT_PENDING") {
      timer.current = setTimeout(() => load(token), 6000);
      return () => { if (timer.current) clearTimeout(timer.current); };
    }
  }, [token, info, load]);

  async function iHavePaid() {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/orders/${code}/paid`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, utr: utr.trim() || undefined }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      await load(token);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }

  if (state === "loading") return <p className="mt-16 text-center text-slate-400">Loading your order…</p>;
  if (state === "missing" || !info) {
    return (
      <div className="card mt-12 p-8 text-center">
        <h1 className="font-display text-2xl font-extrabold text-white">We couldn’t find this order</h1>
        <p className="mt-2 text-slate-400">The link may be incomplete. Open the link from your checkout or confirmation email, or start a new order.</p>
        <Link href="/checkout" className="btn-primary mt-6">Start a new order</Link>
      </div>
    );
  }

  const upiLink = payment.upiId
    ? `upi://pay?pa=${encodeURIComponent(payment.upiId)}&pn=${encodeURIComponent(payment.payeeName || "Store")}&am=99.00&cu=INR&tn=${encodeURIComponent(info.code)}`
    : "";

  // ───────── SUCCESS ─────────
  if (info.status === "PAYMENT_SUCCESSFUL") {
    return (
      <div className="relative mt-10 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-80">
          {Array.from({ length: 22 }).map((_, i) => (
            <span key={i} className="absolute top-0 h-3 w-2 rounded-sm" style={{ left: `${(i * 4.7) % 100}%`, background: ["#FFD83D", "#7C5CFF", "#FF4D5E", "#3DDC97"][i % 4], animation: `confetti ${2.4 + (i % 5) * 0.4}s ease-in ${(i % 7) * 0.12}s both` }} />
          ))}
        </div>
        <div className="card relative p-8 text-center sm:p-10">
          <div className="mx-auto grid h-20 w-20 animate-pop place-items-center rounded-full bg-brand-mint/15 text-4xl text-brand-mint">✓</div>
          <h1 className="mt-5 font-display text-4xl font-extrabold text-white">PAYMENT SUCCESSFUL!</h1>
          <p className="mt-2 text-slate-400">Your payment was verified. “{title}” is unlocked.</p>
          <dl className="mx-auto mt-7 max-w-sm divide-y divide-ink-600 rounded-2xl bg-ink-900 text-left text-sm">
            <div className="flex justify-between px-5 py-3"><dt className="text-slate-400">Order ID</dt><dd className="font-bold text-white">{info.code}</dd></div>
            <div className="flex justify-between px-5 py-3"><dt className="text-slate-400">Amount paid</dt><dd className="font-bold text-brand-yellow">₹{info.amountRupees}</dd></div>
            <div className="flex justify-between gap-4 px-5 py-3"><dt className="text-slate-400">Email</dt><dd className="truncate font-bold text-white">{info.email}</dd></div>
          </dl>
          <a href={`/api/orders/${code}/download?t=${encodeURIComponent(token ?? "")}`} className="btn-primary mt-8 text-xl">⬇ DOWNLOAD YOUR PDF</a>
          <p className="mt-4 text-xs text-slate-500">A confirmation email with your download link is also on its way. Each click creates a fresh secure link that expires in 60 seconds.</p>
        </div>
      </div>
    );
  }

  // ───────── PENDING ─────────
  if (info.status === "PAYMENT_PENDING") {
    return (
      <div className="card mt-10 p-8 text-center sm:p-10">
        <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-ink-600 border-t-brand-yellow" aria-hidden />
        <h1 className="mt-6 font-display text-3xl font-extrabold text-white">Payment pending</h1>
        <p className="mt-3 text-lg text-slate-200">Your payment is being verified. Your PDF will unlock after confirmation.</p>
        <p className="mt-2 text-sm text-slate-400">You can keep this page open — it updates automatically — or come back later using your link. We’ll also email you.</p>
        <div className="mx-auto mt-6 max-w-xs rounded-2xl bg-ink-900 px-5 py-4 text-sm">
          <div className="flex justify-between"><span className="text-slate-400">Order ID</span><b className="text-white">{info.code}</b></div>
          <div className="mt-1 flex justify-between"><span className="text-slate-400">Amount</span><b className="text-brand-yellow">₹{info.amountRupees}</b></div>
        </div>
        {supportEmail && <p className="mt-5 text-xs text-slate-500">Questions? <a className="underline" href={`mailto:${supportEmail}?subject=Order ${info.code}`}>{supportEmail}</a></p>}
      </div>
    );
  }

  // ───────── REJECTED ─────────
  if (info.status === "REJECTED") {
    return (
      <div className="card mt-10 p-8 text-center sm:p-10">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-coral/15 text-3xl text-brand-coral">!</div>
        <h1 className="mt-5 font-display text-3xl font-extrabold text-white">We couldn’t verify this payment</h1>
        {info.rejectReason && <p className="mt-3 text-slate-300">Reason: {info.rejectReason}</p>}
        <p className="mt-3 text-sm text-slate-400">If you did pay ₹99, contact support with your Order ID <b className="text-white">{info.code}</b> and your UPI transaction ID.</p>
        {supportEmail && <a className="btn-ghost mt-5" href={`mailto:${supportEmail}?subject=Order ${info.code}`}>✉️ {supportEmail}</a>}
      </div>
    );
  }

  // ───────── CREATED: payment instructions ─────────
  return (
    <div className="mt-8 space-y-6">
      <div className="reveal text-center">
        <p className="chip">Step 2 of 2 · Pay & confirm</p>
        <h1 className="mt-4 font-display text-4xl font-extrabold text-white">Pay <span className="text-brand-yellow">₹99</span> by UPI</h1>
        <p className="mt-2 text-slate-400">Order <b className="text-white">{info.code}</b> · {title}</p>
      </div>

      <div className="card reveal d1 grid gap-8 p-6 sm:grid-cols-2 sm:p-8">
        <div className="text-center">
          {payment.qrUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={payment.qrUrl} alt="UPI QR code to pay" className="mx-auto w-full max-w-[280px] rounded-2xl bg-white" />
          ) : (
            <div className="grid aspect-square place-items-center rounded-2xl bg-ink-900 text-slate-500">QR not set up yet</div>
          )}
          {upiLink && <a href={upiLink} className="btn-ghost mt-4 w-full sm:hidden">📲 Open my UPI app</a>}
        </div>
        <div className="space-y-4 text-sm">
          <div>
            <div className="text-slate-400">UPI ID</div>
            <div className="mt-1 flex flex-wrap items-center gap-2"><span className="break-all font-display text-xl font-extrabold text-white">{payment.upiId || "—"}</span>{payment.upiId && <CopyButton value={payment.upiId} label="Copy" />}</div>
            {payment.payeeName && <div className="mt-1 text-slate-400">Pay to: <b className="text-slate-200">{payment.payeeName}</b></div>}
          </div>
          <div>
            <div className="text-slate-400">Amount to pay</div>
            <div className="font-display text-3xl font-extrabold text-brand-yellow">₹99.00</div>
          </div>
          <div>
            <div className="text-slate-400">Put this in the payment note</div>
            <div className="mt-1 flex items-center gap-2"><span className="rounded-lg bg-ink-900 px-3 py-1.5 font-bold text-white">{info.code}</span><CopyButton value={info.code} label="Copy" /></div>
          </div>
        </div>
      </div>

      <ol className="card reveal d2 space-y-3 p-6 text-sm text-slate-300 sm:p-8">
        <li><b className="text-white">1.</b> Open any UPI app and scan the QR (or pay to the UPI ID above).</li>
        <li><b className="text-white">2.</b> Enter <b className="text-brand-yellow">exactly ₹99</b> and add <b className="text-white">{info.code}</b> as the note so we can match your payment.</li>
        <li><b className="text-white">3.</b> Come back here and tap <b className="text-white">I HAVE PAID</b>.</li>
      </ol>

      <div className="rounded-2xl border border-brand-yellow/30 bg-brand-yellow/5 p-5 text-sm text-slate-300">
        ⚠️ Scanning the QR does <b>not</b> confirm your payment, and tapping “I HAVE PAID” does <b>not</b> unlock the PDF. Your PDF unlocks only after we verify the real ₹99 payment on our side. A static QR can’t lock the amount, so please double-check you pay exactly ₹99.
      </div>

      <div className="card reveal d3 space-y-4 p-6 sm:p-8">
        <div>
          <label htmlFor="utr" className="label">UPI transaction ID <span className="font-normal text-slate-500">(optional, helps us find your payment faster)</span></label>
          <input id="utr" className="input" placeholder="e.g. 412345678901" value={utr} onChange={(e) => setUtr(e.target.value)} maxLength={40} autoComplete="off" />
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-300">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-yellow-400" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I paid exactly ₹99 to the UPI ID shown above.</span>
        </label>
        {error && <p role="alert" className="rounded-xl border border-brand-coral/40 bg-brand-coral/10 px-4 py-3 text-sm text-brand-coral">{error}</p>}
        <button className="btn-primary w-full text-xl" disabled={!agree || busy} onClick={iHavePaid}>{busy ? "Submitting…" : "I HAVE PAID"}</button>
      </div>
    </div>
  );
}
