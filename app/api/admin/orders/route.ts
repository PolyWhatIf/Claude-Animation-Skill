import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";
const STATUSES = ["CREATED", "PAYMENT_PENDING", "PAYMENT_SUCCESSFUL", "REJECTED"];

export async function GET(req: Request) {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status") ?? "";
  const q = (sp.get("q") ?? "").replace(/[^A-Za-z0-9@._+-]/g, "").slice(0, 80); // strip anything that could alter the filter

  let query = db()
    .from("orders")
    .select("id, order_code, email, status, amount_paise, customer_utr, paid_clicked_at, decided_at, reject_reason, created_at, payments(txn_reference), email_deliveries(status, error, attempts)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (STATUSES.includes(status)) query = query.eq("status", status);
  if (q) query = query.or(`email.ilike.%${q}%,order_code.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return json({ error: "Could not load orders." }, 500);
  return json({ orders: data });
}
