import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const count = async (status: string) => {
    const { count: c } = await db().from("orders").select("id", { count: "exact", head: true }).eq("status", status);
    return c ?? 0;
  };
  const [pending, approved, rejected] = await Promise.all([count("PAYMENT_PENDING"), count("PAYMENT_SUCCESSFUL"), count("REJECTED")]);
  const { data: paid } = await db().from("orders").select("email").eq("status", "PAYMENT_SUCCESSFUL").limit(10000);
  const customers = new Set((paid ?? []).map((r) => String(r.email).toLowerCase())).size;
  return json({ pending, approved, rejected, sales: approved, revenueRupees: approved * 99, customers });
}
