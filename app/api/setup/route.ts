import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { timingSafeEqual } from "crypto";
import { z } from "zod";
import { BUCKET_PDF, BUCKET_PUBLIC, db } from "@/lib/supabase";
import { allow, clientIp, json, readJson, tooMany } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({
  code: z.string().min(1).max(200),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12, "Password must be at least 12 characters.").max(200),
});

const seedFile = (name: string) => readFile(path.join(process.cwd(), "seed", name));
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * One-time browser setup. Works only while SETUP_CODE is set AND no admin exists yet.
 * Creates the buckets, loads the starter PDF/cover/QR, creates the product + payment settings and the first admin.
 */
export async function POST(req: Request) {
  const expected = process.env.SETUP_CODE;
  if (!expected || expected.length < 12) return json({ error: "Setup is disabled." }, 404);
  if (!(await allow(`setup:${clientIp(req)}`, 900, 6))) return tooMany();

  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Invalid input." }, 400);
  if (!same(parsed.data.code, expected)) return json({ error: "Wrong setup code." }, 403);

  const { count } = await db().from("admin_users").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return json({ error: "Setup already completed. Remove SETUP_CODE from your environment variables." }, 409);

  const steps: string[] = [];
  try {
    const buckets: [string, { public: boolean; fileSizeLimit: number; allowedMimeTypes: string[] }][] = [
      [BUCKET_PDF, { public: false, fileSizeLimit: 52428800, allowedMimeTypes: ["application/pdf"] }],
      [BUCKET_PUBLIC, { public: true, fileSizeLimit: 5242880, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"] }],
    ];
    for (const [id, opts] of buckets) {
      const { error } = await db().storage.createBucket(id, opts);
      if (error && !/already exists/i.test(error.message)) throw new Error(`Bucket ${id}: ${error.message}`);
    }
    steps.push("Storage ready");

    const up = async (bucket: string, p: string, file: string, type: string) => {
      const { error } = await db().storage.from(bucket).upload(p, await seedFile(file), { contentType: type, upsert: true });
      if (error) throw new Error(`Upload ${file}: ${error.message}`);
      return p;
    };

    const { data: existing } = await db().from("products").select("id").limit(1).maybeSingle();
    if (!existing) {
      // The paid PDF is deliberately NOT in the public repo; upload it in Admin -> Product after setup.
      const hasPdf = existsSync(path.join(process.cwd(), "seed", "product.pdf"));
      const pdf = hasPdf ? await up(BUCKET_PDF, "pdf/seed-guide.pdf", "product.pdf", "application/pdf") : null;
      const cover = await up(BUCKET_PUBLIC, "covers/seed-cover.webp", "cover.webp", "image/webp");
      const { error } = await db().from("products").insert({
        title: "Toon2D Shorts — Complete Guide for Beginners",
        tagline: "Turn your script and voice-over into a vertical 2D cartoon Short with Claude — step by step, no animation experience needed.",
        description:
          "A short, beginner-friendly PDF that walks you through the whole workflow: upload the toon2d-shorts skill, add your voice-over and matching script, tell Claude your topic, and let it build, render and check a vertical 1080 × 1920 Short with word-synced captions.\n\nYou get copy-and-paste prompts, a clear picture of what happens at each production stage, and fixes for the problems beginners hit most.",
        features: [
          "A simple 3-step workflow: upload the skill, add voice-over + script, ask for your video",
          "Copy-and-paste prompts for every step",
          "Vertical 1080 × 1920 Shorts with word-synced captions",
          "Troubleshooting for audio/caption mismatch, render stops and missing files",
          "Tips for stronger scripts, cleaner narration and better results",
          "Written for beginners — no animation experience required",
        ],
        includes: [
          "5-page quick-start guide (PDF)",
          "Step-by-step instructions to create your first Short",
          "Ready-to-use prompts for upload, script and topic",
          "Overview of the 6-stage production workflow",
          "Troubleshooting checklist",
          "Example topics and pro tips",
        ],
        pdf_path: pdf,
        cover_path: cover,
      });
      if (error) throw new Error(`Product: ${error.message}`);
    }
    steps.push("Product loaded");

    const { data: ps } = await db().from("payment_settings").select("id").eq("id", 1).maybeSingle();
    if (!ps) {
      const qr = await up(BUCKET_PUBLIC, "qr/seed-qr.png", "qr.png", "image/png");
      const { error } = await db().from("payment_settings").insert({ id: 1, upi_id: "aagman9@fam", payee_name: "Aagman Sharma", qr_path: qr });
      if (error) throw new Error(`Payment settings: ${error.message}`);
    }
    steps.push("Payment QR + UPI ID loaded");

    const { error: aErr } = await db().from("admin_users").insert({ email: parsed.data.email, password_hash: await bcrypt.hash(parsed.data.password, 12) });
    if (aErr) throw new Error(`Admin: ${aErr.message}`);
    steps.push("Admin account created");
  } catch (e) {
    console.error("setup failed", e);
    return json({ error: e instanceof Error ? e.message : "Setup failed.", steps }, 500);
  }
  return json({ ok: true, steps });
}
