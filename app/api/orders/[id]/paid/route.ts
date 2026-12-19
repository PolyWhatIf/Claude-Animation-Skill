import { z } from "zod";
import { db } from "@/lib/supabase";
import { findOrderByToken } from "@/lib/orders";
import { allow, clientIp, json, readJson, tooMany } from "@/lib/http";
import { notifyAdminPending } from "@/lib/email";

export const dynamic = "force-dynamic";

const Body = z.object({
  token: z.string().min(10).max(100),
  // Optional hint typed by the customer. It is only shown to the admin and is never trusted.
  utr: z.string().trim().max(40).regex(/^[A-Za-z0-9 ._-]*$/, "Reference can only contain letters, numbers, spaces . _ -").optional(),
});

/**
 * "I HAVE PAID" — this ONLY moves the order from CREATED to PAYMENT_PENDING.
 * It cannot unlock anything: only the admin approve endpoint can reach PAYMENT_SUCCESSFUL.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!(await allow(`paid:${clientIp(req)}`, 600, 15))) return tooMany();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, 400);

  const order = await findOrderByToken(params.id, parsed.data.token);
  if (!order) return json({ error: "Order not found." }, 404);
  if (order.status !== "CREATED") return json({ status: order.status }); // idempotent

  const { data: updated } = await db()
    .from("orders")
    .update({ status: "PAYMENT_PENDING", paid_clicked_at: new Date().toISOString(), customer_utr: parsed.data.utr || null })
    .eq("id", order.id)
    .eq("status", "CREATED") // atomic: only the first click wins
    .select("order_code, email, customer_utr")
    .maybeSingle();

  if (updated) await notifyAdminPending(updated);
  return json({ status: "PAYMENT_PENDING" });
}
