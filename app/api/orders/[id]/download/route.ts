import { NextResponse } from "next/server";
import { BUCKET_PDF, db } from "@/lib/supabase";
import { findOrderByToken } from "@/lib/orders";
import { allow, clientIp, json, tooMany } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Mints a 60-second signed URL for the private PDF — only for an APPROVED order with a valid token. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!(await allow(`dl:${clientIp(req)}`, 600, 30))) return tooMany();
  const order = await findOrderByToken(params.id, new URL(req.url).searchParams.get("t"));
  if (!order) return json({ error: "Order not found." }, 404);
  if (order.status !== "PAYMENT_SUCCESSFUL") return json({ error: "This order has not been approved yet." }, 403);

  const { data: product } = await db().from("products").select("title, pdf_path").eq("id", order.product_id).single();
  if (!product?.pdf_path) return json({ error: "File is not available. Please contact support." }, 500);

  const { data: ok } = await db().rpc("consume_download", { p_order: order.id });
  if (ok !== true) return json({ error: "Download limit reached. Please contact support." }, 429);

  const filename = `${product.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 80) || "download"}.pdf`;
  const { data, error } = await db().storage.from(BUCKET_PDF).createSignedUrl(product.pdf_path, 60, { download: filename });
  if (error || !data) return json({ error: "Could not prepare your download. Please try again." }, 500);
  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
