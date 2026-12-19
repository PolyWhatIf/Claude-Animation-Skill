import Link from "next/link";
import { getStorefront } from "@/lib/settings";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

const FAQ: [string, string][] = [
  ["How do I pay?", "Click Buy Now, enter your email, then scan the UPI QR with any UPI app (GPay, PhonePe, Paytm, BHIM…) and pay exactly ₹99. After paying, tap “I HAVE PAID”."],
  ["When do I get the PDF?", "Payments are checked by hand against the real bank/UPI record, so it is not instant. As soon as it is approved, the page unlocks and you get a confirmation email with your secure download link."],
  ["Does tapping “I HAVE PAID” unlock the PDF?", "No. It only tells us to look for your payment. The PDF unlocks only after the payment is verified and approved on our side."],
  ["What if I paid a different amount?", "The price is fixed at ₹99. If a different amount arrives, the order can’t be approved automatically — contact support with your Order ID and we’ll sort it out."],
  ["Do I need anything besides the PDF?", "The guide walks you through the workflow. You’ll need a Claude account with file uploads and code execution available, your own voice-over and matching script, and the toon2d-shorts skill file the guide refers to."],
  ["Is this affiliated with Anthropic?", "No. This is an independent guide. Claude is a product of Anthropic; this store and guide are not sponsored by, endorsed by or affiliated with Anthropic."],
  ["I didn’t receive my email.", "Check spam first. You can also reopen your order page (saved in your browser) to download. Still stuck? Email support with your Order ID."],
];

export default async function Home() {
  const { product, brand, supportEmail } = await getStorefront();
  const title = product?.title ?? "Toon2D Shorts — Complete Guide for Beginners";
  const features = product?.features.length ? product.features : [];
  const includes = product?.includes.length ? product.includes : [];

  return (
    <div className="overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-ink-700/60 bg-ink-950/75 backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <Logo brand={brand} />
          <div className="hidden items-center gap-7 text-sm font-semibold text-slate-300 md:flex">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#included" className="hover:text-white">What’s inside</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
            <a href="#support" className="hover:text-white">Support</a>
          </div>
          <Link href="/checkout" className="btn-primary !px-5 !py-2.5 !text-base">Buy · ₹99</Link>
        </nav>
      </header>

      <main>
        {/* HERO */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-2 md:pt-20">
          <div>
            <span className="chip reveal">🎬 Beginner-friendly PDF guide</span>
            <h1 className="reveal d1 mt-5 font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-white sm:text-6xl">
              Turn your script into a <span className="bg-gradient-to-r from-brand-yellow via-brand-coral to-brand-violet bg-clip-text text-transparent">2D cartoon Short</span>
            </h1>
            <p className="reveal d2 mt-5 max-w-lg text-lg leading-relaxed text-slate-300">
              {product?.tagline || "A step-by-step guide to making vertical animated Shorts with Claude — from voice-over and script to a finished video."}
            </p>
            <div className="reveal d3 mt-8 flex flex-wrap items-center gap-4">
              <Link href="/checkout" className="btn-primary text-xl">BUY NOW – ₹99</Link>
              <div className="text-sm text-slate-400">
                <div className="font-bold text-slate-200">One-time ₹99 · UPI</div>
                <div>Unlocks after payment is verified</div>
              </div>
            </div>
            <ul className="reveal d4 mt-8 flex flex-wrap gap-2.5 text-xs">
              {["Secure private download", "Confirmation email", "5-page PDF", "No subscription"].map((t) => (
                <li key={t} className="chip">✓ {t}</li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-sm">
            <div className="absolute -inset-6 rounded-[2.5rem] bg-gradient-to-br from-brand-violet/40 via-transparent to-brand-coral/30 blur-3xl" aria-hidden />
            {product?.coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.coverUrl}
                alt={`${title} — cover`}
                width={900}
                height={1350}
                fetchPriority="high"
                className="relative animate-float rounded-3xl border border-ink-600 shadow-2xl shadow-black/60"
              />
            ) : (
              <div className="relative grid aspect-[2/3] place-items-center rounded-3xl border border-ink-600 bg-ink-800 text-slate-500">Cover coming soon</div>
            )}
            <div className="absolute -bottom-4 -left-3 rotate-[-4deg] rounded-2xl bg-brand-yellow px-4 py-2 font-display text-2xl font-extrabold text-ink-800 shadow-xl">₹99</div>
          </div>
        </section>

        {/* ABOUT */}
        <section className="mx-auto max-w-3xl px-5 py-10 text-center">
          <h2 className="font-display text-3xl font-extrabold text-white sm:text-4xl">{title}</h2>
          <p className="mt-5 whitespace-pre-line text-lg leading-relaxed text-slate-300">
            {product?.description || "Everything you need to understand the workflow, written for people with no animation experience."}
          </p>
        </section>

        {/* FEATURES */}
        {features.length > 0 && (
          <section id="features" className="mx-auto max-w-6xl px-5 py-16">
            <h2 className="text-center font-display text-3xl font-extrabold text-white sm:text-4xl">Why you’ll like it</h2>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f, i) => (
                <div key={i} className="card p-6 transition duration-300 hover:-translate-y-1 hover:border-brand-violet/70">
                  <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-violet to-brand-coral font-display font-extrabold text-white">{i + 1}</div>
                  <p className="font-semibold leading-snug text-slate-100">{f}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* INCLUDED */}
        {includes.length > 0 && (
          <section id="included" className="mx-auto max-w-4xl px-5 py-16">
            <div className="card p-8 sm:p-10">
              <h2 className="font-display text-3xl font-extrabold text-white">What’s inside the PDF</h2>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {includes.map((x, i) => (
                  <li key={i} className="flex gap-3 text-slate-200">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-mint/15 text-sm font-bold text-brand-mint">✓</span>
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* HOW IT WORKS */}
        <section id="how" className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-center font-display text-3xl font-extrabold text-white sm:text-4xl">How buying works</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-slate-400">Simple and transparent — every payment is verified by a real person before the PDF unlocks.</p>
          <ol className="mt-10 grid gap-5 md:grid-cols-4">
            {[
              ["Enter your email", "Start checkout and get a unique Order ID."],
              ["Pay ₹99 by UPI", "Scan the QR (or tap to open your UPI app) and pay exactly ₹99."],
              ["We verify it", "We match your payment to your order. You’ll see a “being verified” page."],
              ["Download", "Once approved: success page + email with your secure download link."],
            ].map(([h, p], i) => (
              <li key={h} className="card p-6">
                <div className="font-display text-4xl font-extrabold text-brand-yellow/90">0{i + 1}</div>
                <h3 className="mt-3 font-display text-lg font-extrabold text-white">{h}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{p}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* PRICE CTA */}
        <section className="mx-auto max-w-4xl px-5 py-16">
          <div className="relative overflow-hidden rounded-[2rem] border border-brand-violet/50 bg-gradient-to-br from-ink-700 via-ink-800 to-ink-900 p-10 text-center">
            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-brand-violet/30 blur-3xl" aria-hidden />
            <p className="chip mx-auto">Fixed price · no hidden fees</p>
            <div className="mt-4 font-display text-7xl font-extrabold text-white">₹99</div>
            <p className="mt-2 text-slate-400">{title}</p>
            <Link href="/checkout" className="btn-primary mt-7 text-xl">BUY NOW – ₹99</Link>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-16">
          <h2 className="text-center font-display text-3xl font-extrabold text-white sm:text-4xl">Frequently asked questions</h2>
          <div className="mt-8 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="card group px-6 py-4">
                <summary className="flex cursor-pointer items-center justify-between gap-4 font-semibold text-white">
                  {q}
                  <span className="faq-plus text-2xl text-brand-yellow transition-transform">+</span>
                </summary>
                <p className="mt-3 leading-relaxed text-slate-400">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* SUPPORT */}
        <section id="support" className="mx-auto max-w-3xl px-5 pb-20 pt-6 text-center">
          <div className="card p-8">
            <h2 className="font-display text-2xl font-extrabold text-white">Need help?</h2>
            <p className="mt-2 text-slate-400">Include your Order ID (like ORD-XXXXXXXX) so we can find your purchase quickly.</p>
            {supportEmail ? (
              <a href={`mailto:${supportEmail}`} className="btn-ghost mt-5">✉️ {supportEmail}</a>
            ) : (
              <p className="mt-4 text-sm text-slate-500">Support email coming soon.</p>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-700/70 px-5 py-8 text-center text-xs leading-relaxed text-slate-500">
        <p>© {new Date().getFullYear()} {brand}. Digital product — delivered as a PDF download.</p>
        <p className="mt-1">Independent guide. Not sponsored by, endorsed by or affiliated with Anthropic. Claude is a product of Anthropic.</p>
      </footer>
    </div>
  );
}
