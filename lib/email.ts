import "server-only";
import { Resend } from "resend";
import { db } from "./supabase";

const KIND = "purchase_confirmation";
export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const brand = () => process.env.NEXT_PUBLIC_BRAND_NAME || "Toon2D Guides";
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function client() {
  const key = process.env.RESEND_API_KEY;
  return key ? new Resend(key) : null;
}

/**
 * Sends the purchase confirmation at most once per order.
 * The email_deliveries row (unique per order+kind) is "claimed" atomically before sending,
 * so concurrent calls or retries can never double-send. Failures are recorded and can be retried.
 */
export async function sendPurchaseEmail(orderId: string, rawToken: string): Promise<{ ok: boolean; error?: string }> {
  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data: claimed } = await db()
    .from("email_deliveries")
    .select("id, attempts, status, updated_at")
    .eq("order_id", orderId)
    .eq("kind", KIND)
    .maybeSingle();
  if (!claimed) return { ok: false, error: "No email record for this order." };
  if (claimed.status === "sent") return { ok: true };

  const { data: won } = await db()
    .from("email_deliveries")
    .update({ status: "sending", attempts: claimed.attempts + 1, updated_at: new Date().toISOString() })
    .eq("id", claimed.id)
    .or(`status.in.(pending,failed),and(status.eq.sending,updated_at.lt.${staleBefore})`)
    .select("id, attempts")
    .maybeSingle();
  if (!won) return { ok: true }; // another request is already sending / has sent it

  const fail = async (error: string) => {
    await db().from("email_deliveries").update({ status: "failed", error: error.slice(0, 500), updated_at: new Date().toISOString() }).eq("id", won.id);
    return { ok: false, error };
  };

  const resend = client();
  const from = process.env.EMAIL_FROM;
  if (!resend || !from) return fail("Email is not configured (RESEND_API_KEY / EMAIL_FROM).");

  const { data: order } = await db().from("orders").select("order_code, email, amount_paise, product_id").eq("id", orderId).single();
  if (!order) return fail("Order not found.");
  const { data: product } = await db().from("products").select("title").eq("id", order.product_id).single();

  const dl = `${siteUrl()}/api/orders/${order.order_code}/download?t=${encodeURIComponent(rawToken)}`;
  const page = `${siteUrl()}/order/${order.order_code}?t=${encodeURIComponent(rawToken)}`;
  const amount = `₹${(order.amount_paise / 100).toFixed(2)}`;
  const title = esc(product?.title ?? "Your PDF");

  const html = `<!doctype html><html><body style="margin:0;background:#07070d;font-family:Arial,Helvetica,sans-serif;color:#e9e9f5">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#07070d;padding:28px 12px"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#14142a;border-radius:18px;overflow:hidden;border:1px solid #2a2a52">
<tr><td style="padding:28px 32px;background:linear-gradient(135deg,#7C5CFF,#FF4D5E)"><div style="font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#fff;opacity:.85">${esc(brand())}</div>
<div style="font-size:26px;font-weight:800;color:#fff;margin-top:6px">Payment confirmed ✅</div></td></tr>
<tr><td style="padding:28px 32px;line-height:1.6;font-size:15px">
<p style="margin:0 0 16px">Thank you for your purchase! Your payment has been verified and <b>${title}</b> is unlocked.</p>
<table width="100%" cellpadding="8" cellspacing="0" style="background:#0d0d18;border-radius:12px;font-size:14px">
<tr><td style="color:#9a9ac0">Customer</td><td align="right">${esc(order.email)}</td></tr>
<tr><td style="color:#9a9ac0">Order ID</td><td align="right"><b>${esc(order.order_code)}</b></td></tr>
<tr><td style="color:#9a9ac0">Amount confirmed</td><td align="right"><b>${amount}</b></td></tr>
<tr><td style="color:#9a9ac0">Status</td><td align="right" style="color:#3DDC97"><b>Payment successful</b></td></tr></table>
<p style="text-align:center;margin:26px 0"><a href="${dl}" style="background:#FFD83D;color:#14142a;text-decoration:none;font-weight:800;padding:14px 28px;border-radius:12px;display:inline-block">Download your PDF</a></p>
<p style="margin:0 0 10px;font-size:13px;color:#9a9ac0">Each click creates a fresh, short-lived secure link, so you can re-use this email to download again (limited number of downloads). Keep this email private — anyone with the link can download the file.</p>
<p style="margin:0;font-size:13px;color:#9a9ac0">Your order page: <a href="${page}" style="color:#FFD83D">${esc(order.order_code)}</a></p>
<p style="margin:22px 0 0">Thanks again for supporting ${esc(brand())} 💛</p></td></tr></table></td></tr></table></body></html>`;

  const text = `Payment confirmed — thank you!\n\nCustomer: ${order.email}\nOrder ID: ${order.order_code}\nAmount confirmed: ${amount}\n\nDownload your PDF: ${dl}\n\nKeep this email private; anyone with the link can download the file.\n\nThanks for supporting ${brand()}!`;

  try {
    const { data, error } = await resend.emails.send(
      { from, to: order.email, subject: "Your PDF Purchase Was Successful!", html, text },
      { idempotencyKey: `purchase/${orderId}/${won.attempts}` }
    );
    if (error) return fail(error.message || "Resend rejected the email.");
    await db().from("email_deliveries").update({ status: "sent", provider_id: data?.id ?? null, error: null, updated_at: new Date().toISOString() }).eq("id", won.id);
    return { ok: true };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Unknown email error.");
  }
}

/** Best-effort alert to the store owner. Never blocks or fails the customer's request. */
export async function notifyAdminPending(order: { order_code: string; email: string; customer_utr: string | null }) {
  try {
    const resend = client();
    const from = process.env.EMAIL_FROM;
    const to = process.env.ADMIN_NOTIFY_EMAIL;
    if (!resend || !from || !to) return;
    await resend.emails.send({
      from,
      to,
      subject: `New pending order ${order.order_code} — check FamApp for ₹99`,
      html: `<p>A customer says they paid <b>₹99</b>.</p><p>Order: <b>${esc(order.order_code)}</b><br>Email: ${esc(order.email)}<br>Customer-entered reference: ${esc(order.customer_utr ?? "—")}</p><p>Check your FamApp history, then <a href="${siteUrl()}/admin">open the admin panel</a> to approve or reject.</p>`,
    });
  } catch (e) {
    console.error("admin notification failed", e);
  }
}
