"use client";
import { useState } from "react";

export default function SetupPage() {
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string[] | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, email, password }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) setDone(data.steps ?? []);
    else setError(data.error || "Setup failed.");
    setBusy(false);
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <div className="card w-full max-w-md p-8">
        <h1 className="font-display text-2xl font-extrabold text-white">One-time store setup</h1>
        {done ? (
          <div className="mt-5 space-y-4">
            <ul className="space-y-1 text-brand-mint">{done.map((s) => <li key={s}>✓ {s}</li>)}</ul>
            <p className="text-sm text-slate-300">Done! Now delete <b>SETUP_CODE</b> from your Vercel environment variables and redeploy, then sign in.</p>
            <a href="/admin/login" className="btn-primary w-full">Go to admin login</a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <p className="text-sm text-slate-400">Loads your PDF, cover, QR and UPI ID and creates your admin account. Works only once.</p>
            <div><label className="label" htmlFor="c">Setup code (SETUP_CODE from Vercel)</label><input id="c" type="password" className="input" value={code} onChange={(e) => setCode(e.target.value)} required autoComplete="off" /></div>
            <div><label className="label" htmlFor="e">Your admin email</label><input id="e" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></div>
            <div><label className="label" htmlFor="p">Admin password (12+ characters)</label><input id="p" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" /></div>
            {error && <p role="alert" className="text-sm text-brand-coral">{error}</p>}
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Setting up…" : "Run setup"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
