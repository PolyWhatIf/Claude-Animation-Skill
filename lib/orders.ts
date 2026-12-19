import "server-only";
import { db } from "./supabase";
import { ORDER_CODE_RE, hashToken, safeEqualHex } from "./tokens";

export type OrderRow = {
  id: string;
  order_code: string;
  product_id: string;
  email: string;
  amount_paise: number;
  status: "CREATED" | "PAYMENT_PENDING" | "PAYMENT_SUCCESSFUL" | "REJECTED";
  access_token_hash: string;
  customer_utr: string | null;
  paid_clicked_at: string | null;
  decided_at: string | null;
  reject_reason: string | null;
  created_at: string;
};

/**
 * Returns the order only if `token` is the order's secret access token
 * (given when the order was created) or its download token (given in the confirmation email).
 */
export async function findOrderByToken(code: string, token: string | null): Promise<OrderRow | null> {
  if (!token || token.length > 100 || !ORDER_CODE_RE.test(code)) return null;
  const { data: o } = await db().from("orders").select("*").eq("order_code", code).maybeSingle();
  if (!o) return null;
  const h = hashToken(token);
  if (safeEqualHex(h, o.access_token_hash)) return o as OrderRow;
  const { data: p } = await db().from("download_permissions").select("token_hash").eq("order_id", o.id).maybeSingle();
  if (p && safeEqualHex(h, p.token_hash)) return o as OrderRow;
  return null;
}
