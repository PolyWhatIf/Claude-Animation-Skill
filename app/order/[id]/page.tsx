import { getStorefront } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { OrderClient } from "./OrderClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your order", robots: { index: false, follow: false } };

export default async function OrderPage({ params }: { params: { id: string } }) {
  const { product, payment, brand, supportEmail } = await getStorefront();
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <Logo brand={brand} />
      <OrderClient code={params.id} payment={payment} title={product?.title ?? "Your PDF"} supportEmail={supportEmail} />
    </div>
  );
}
