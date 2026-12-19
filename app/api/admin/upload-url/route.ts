import { randomBytes } from "crypto";
import { z } from "zod";
import { BUCKET_PDF, BUCKET_PUBLIC, db } from "@/lib/supabase";
import { requireAdmin } from "@/lib/auth";
import { json, readJson } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({ kind: z.enum(["pdf", "cover", "qr"]), contentType: z.string().max(100) });
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Gives the admin's browser a one-time signed upload URL so big files go straight to Supabase Storage. */
export async function POST(req: Request) {
  if (!(await requireAdmin())) return json({ error: "Unauthorized" }, 401);
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid request." }, 400);
  const { kind, contentType } = parsed.data;

  const ext = EXT[contentType];
  if (!ext || (kind === "pdf") !== (ext === "pdf")) {
    return json({ error: kind === "pdf" ? "Please choose a PDF file." : "Please choose a PNG, JPG or WebP image." }, 400);
  }
  const bucket = kind === "pdf" ? BUCKET_PDF : BUCKET_PUBLIC;
  const folder = kind === "pdf" ? "pdf" : kind === "cover" ? "covers" : "qr";
  const path = `${folder}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  const { data, error } = await db().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) return json({ error: "Could not start the upload." }, 500);
  return json({ bucket, path, token: data.token });
}
