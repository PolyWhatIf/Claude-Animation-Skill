import { z } from "zod";
import { BUCKET_PUBLIC, db, publicAssetUrl } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({
  upiId: z.string().trim().regex(/^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9]{2,64}$/, "Enter a valid UPI ID, e.g. name@fam"),
  payeeName: z.string().trim().min(1).max(80),
  qrPath: z.string().max(200).regex(/^qr\/[A-Za-z0-9._-]+$/).optional(),
});

export async function GET() {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const { data } = await db().from("payment_settings").select("*").eq("id", 1).maybeSingle();
  return json({ settings: data ? { ...data, qrUrl: publicAssetUrl(data.qr_path) } : null, priceRupees: 99 });
}

export async function PUT(req: Request) {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, 400);
  const b = parsed.data;

  const { data: cur } = await db().from("payment_settings").select("qr_path").eq("id", 1).maybeSingle();
  const row: Record<string, unknown> = { id: 1, upi_id: b.upiId, payee_name: b.payeeName, updated_at: new Date().toISOString() };
  if (b.qrPath) row.qr_path = b.qrPath;
  const { error } = await db().from("payment_settings").upsert(row);
  if (error) return json({ error: "Could not save." }, 500);
  if (b.qrPath && cur?.qr_path && cur.qr_path !== b.qrPath) await db().storage.from(BUCKET_PUBLIC).remove([cur.qr_path]);
  return json({ ok: true });
}
