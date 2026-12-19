import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { hashToken, newToken } from "@/lib/tokens";
import { sendPurchaseEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

/** Retry a confirmation email that has NOT been delivered. Never sends a second copy once one succeeded. */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  if (!/^[0-9a-f-]{36}$/.test(params.id)) return json({ error: "Bad order id." }, 400);

  const { data: order } = await db().from("orders").select("status").eq("id", params.id).maybeSingle();
  if (order?.status !== "PAYMENT_SUCCESSFUL") return json({ error: "Only approved orders have a confirmation email." }, 409);
  const { data: delivery } = await db().from("email_deliveries").select("status").eq("order_id", params.id).eq("kind", "purchase_confirmation").maybeSingle();
  if (!delivery) return json({ error: "No email record." }, 404);
  if (delivery.status === "sent") return json({ error: "The confirmation email was already sent." }, 409);

  // The raw download token is never stored, so a retry issues a fresh one (the old one stops working).
  const token = newToken();
  await db().from("download_permissions").update({ token_hash: hashToken(token) }).eq("order_id", params.id);
  const r = await sendPurchaseEmail(params.id, token);
  return json({ ok: r.ok, emailSent: r.ok, emailError: r.error ?? null });
}
