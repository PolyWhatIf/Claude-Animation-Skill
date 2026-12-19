import { getStorefront } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { CheckoutForm } from "./CheckoutForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const { product, brand } = await getStorefront();
  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <Logo brand={brand} />
      <div className="mt-10 grid items-start gap-8 md:grid-cols-5">
        <div className="card reveal p-7 md:col-span-3">
          <p className="chip">Step 1 of 2 · Your details</p>
          <h1 className="mt-4 font-display text-3xl font-extrabold text-white">Where should we send your PDF?</h1>
          <p className="mt-2 text-slate-400">We’ll email your confirmation and download link here once your payment is verified.</p>
          {product ? <CheckoutForm /> : <p className="mt-6 text-brand-coral">This product isn’t available right now. Please check back soon.</p>}
        </div>
        <aside className="card reveal d1 p-6 md:col-span-2">
          <h2 className="font-display text-lg font-extrabold text-white">Order summary</h2>
          {product?.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.coverUrl} alt="" width={900} height={1350} className="mx-auto mt-4 w-40 rounded-xl border border-ink-600" />
          )}
          <p className="mt-4 font-semibold text-slate-100">{product?.title}</p>
          <div className="mt-4 flex items-center justify-between border-t border-ink-600 pt-4">
            <span className="text-slate-400">Total</span>
            <span className="font-display text-3xl font-extrabold text-brand-yellow">₹99</span>
          </div>
          <p className="mt-3 text-xs text-slate-500">Fixed price. Paid by UPI and verified manually.</p>
        </aside>
      </div>
    </div>
  );
}
