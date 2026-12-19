"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function CheckoutForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      try { localStorage.setItem(`order:${data.code}`, data.token); } catch {}
      router.push(`/order/${data.code}?t=${encodeURIComponent(data.token)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div>
        <label htmlFor="email" className="label">Email address</label>
        <input id="email" type="email" required autoComplete="email" inputMode="email" placeholder="you@example.com" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {error && <p role="alert" className="rounded-xl border border-brand-coral/40 bg-brand-coral/10 px-4 py-3 text-sm text-brand-coral">{error}</p>}
      <button className="btn-primary w-full" disabled={busy || !email}>{busy ? "Creating your order…" : "Continue to payment · ₹99"}</button>
      <p className="text-center text-xs text-slate-500">Double-check your email — your download link is sent there.</p>
    </form>
  );
}
