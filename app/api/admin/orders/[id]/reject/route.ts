import { z } from "zod";
import { db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";
const Body = z.object({ reason: z.string().trim().min(3, "Add a short reason.").max(300) });

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const admin = await requireAdmin();
  if (!admin) return json({ error: "Unauthorized" }, 401);
  if (!/^[0-9a-f-]{36}$/.test(params.id)) return json({ error: "Bad order id." }, 400);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, 400);

  const { data, error } = await db().rpc("reject_order", { p_order: params.id, p_admin: admin.id, p_reason: parsed.data.reason });
  if (error) return json({ error: "Rejection failed." }, 500);
  if (!data?.ok) return json({ error: "This order is not waiting for a decision." }, 409);
  return json({ ok: true });
}
