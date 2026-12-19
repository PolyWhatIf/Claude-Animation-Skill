import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json, readJson } from "@/lib/http";
import { hashToken, newToken } from "@/lib/tokens";
import { sendPurchaseEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

const Body = z.object({
  txnReference: z.string().trim().min(6).max(64).regex(/^[A-Za-z0-9._-]+$/, "Reference may only contain letters, numbers, . _ -"),
  amountRupees: z.number(),
  confirmed: z.literal(true, { errorMap: () => ({ message: "Tick the box to confirm you checked FamApp." }) }),
});

const MESSAGES: Record<string, string> = {
  amount_mismatch: "Amount must be exactly ₹99. Reject this order if a different amount arrived.",
  bad_reference: "Transaction reference is too short.",
  duplicate_reference: "That transaction reference was already used for another order.",
  not_pending: "This order is not waiting for approval (already decided, or the customer hasn't clicked I HAVE PAID).",
  not_found: "Order not found.",
};

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return json({ error: "Unauthorized" }, 401);
  if (!/^[0-9a-f-]{36}$/.test(params.id)) return json({ error: "Bad order id." }, 400);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, 400);

  const token = newToken();
  const { data, error } = await db().rpc("approve_order", {
    p_order: params.id,
    p_txn: parsed.data.txnReference,
    p_amount: Math.round(parsed.data.amountRupees * 100),
    p_admin: admin.id,
    p_token_hash: hashToken(token),
  });
  if (error) {
    console.error("approve_order failed", error.message);
    return json({ error: "Approval failed. Nothing was changed." }, 500);
  }
  if (!data?.ok) return json({ error: MESSAGES[data?.error as string] ?? "Could not approve." }, 409);

  const email = await sendPurchaseEmail(params.id, token);
  return json({ ok: true, emailSent: email.ok, emailError: email.error ?? null });
}
