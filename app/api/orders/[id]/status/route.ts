import { findOrderByToken } from "@/lib/orders";
import { allow, clientIp, json, tooMany } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!(await allow(`status:${clientIp(req)}`, 600, 300))) return tooMany();
  const token = new URL(req.url).searchParams.get("t");
  const order = await findOrderByToken(params.id, token);
  if (!order) return json({ error: "Order not found." }, 404);
  return json({
    code: order.order_code,
    status: order.status,
    amountRupees: order.amount_paise / 100,
    email: order.email,
    rejectReason: order.status === "REJECTED" ? order.reject_reason : null,
  });
}
