// One-time setup: creates storage buckets, uploads the starter files in ./seed and creates the product + payment settings.
// Safe to re-run: it never overwrites a product or payment settings that already exist.
import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first."); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

async function ensureBucket(id, opts) {
  const { error } = await sb.storage.createBucket(id, opts);
  if (error && !/already exists/i.test(error.message)) throw error;
}
async function upload(bucket, path, file, contentType) {
  const { error } = await sb.storage.from(bucket).upload(path, await readFile(new URL(`../seed/${file}`, import.meta.url)), { contentType, upsert: true });
  if (error) throw error;
  return path;
}

await ensureBucket("private-pdfs", { public: false, fileSizeLimit: 52428800, allowedMimeTypes: ["application/pdf"] });
await ensureBucket("public-assets", { public: true, fileSizeLimit: 5242880, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"] });

const { data: existing } = await sb.from("products").select("id").limit(1).maybeSingle();
if (!existing) {
  const pdf = await upload("private-pdfs", "pdf/seed-guide.pdf", "product.pdf", "application/pdf");
  const cover = await upload("public-assets", "covers/seed-cover.webp", "cover.webp", "image/webp");
  const { error } = await sb.from("products").insert({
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
  if (error) throw error;
  console.log("✓ Product created");
} else console.log("• Product already exists — left unchanged");

const { data: ps } = await sb.from("payment_settings").select("id").eq("id", 1).maybeSingle();
if (!ps) {
  const qr = await upload("public-assets", "qr/seed-qr.png", "qr.png", "image/png");
  const { error } = await sb.from("payment_settings").insert({ id: 1, upi_id: "aagman9@fam", payee_name: "Aagman Sharma", qr_path: qr });
  if (error) throw error;
  console.log("✓ Payment settings created");
} else console.log("• Payment settings already exist — left unchanged");
console.log("Done. Next: npm run create-admin");
