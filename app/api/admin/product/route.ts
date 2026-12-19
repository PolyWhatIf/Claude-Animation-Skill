import { z } from "zod";
import { BUCKET_PDF, BUCKET_PUBLIC, db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const list = z.array(z.string().trim().min(1).max(200)).max(20);
const safePath = (prefix: string) => z.string().max(200).regex(new RegExp(`^${prefix}/[A-Za-z0-9._-]+$`));
const Body = z.object({
  title: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(200),
  description: z.string().trim().max(4000),
  features: list,
  includes: list,
  pdfPath: safePath("pdf").optional(),
  coverPath: safePath("covers").optional(),
});

export async function GET() {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const { data } = await db().from("products").select("*").eq("active", true).limit(1).maybeSingle();
  return json({ product: data });
}

export async function PUT(req: Request) {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, 400);
  const b = parsed.data;

  const { data: cur } = await db().from("products").select("id, pdf_path, cover_path").eq("active", true).limit(1).maybeSingle();
  if (!cur) return json({ error: "No product found. Run the seed script first." }, 404);

  const patch: Record<string, unknown> = {
    title: b.title, tagline: b.tagline, description: b.description,
    features: b.features, includes: b.includes, updated_at: new Date().toISOString(),
  };
  if (b.pdfPath) patch.pdf_path = b.pdfPath;
  if (b.coverPath) patch.cover_path = b.coverPath;
  const { error } = await db().from("products").update(patch).eq("id", cur.id);
  if (error) return json({ error: "Could not save." }, 500);

  // Tidy up replaced files (best effort).
  if (b.pdfPath && cur.pdf_path && cur.pdf_path !== b.pdfPath) await db().storage.from(BUCKET_PDF).remove([cur.pdf_path]);
  if (b.coverPath && cur.cover_path && cur.cover_path !== b.coverPath) await db().storage.from(BUCKET_PUBLIC).remove([cur.cover_path]);
  return json({ ok: true });
}
