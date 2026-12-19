import "server-only";
import { db, publicAssetUrl } from "./supabase";

export type Storefront = {
  product: {
    id: string;
    title: string;
    tagline: string;
    description: string;
    features: string[];
    includes: string[];
    coverUrl: string | null;
    hasPdf: boolean;
  } | null;
  payment: { upiId: string; payeeName: string; qrUrl: string | null };
  brand: string;
  supportEmail: string;
};

const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);

export async function getStorefront(): Promise<Storefront> {
  const [{ data: p, error: pe }, { data: s, error: se }] = await Promise.all([
    db().from("products").select("*").eq("active", true).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("payment_settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (pe || se) console.error("getStorefront error", pe?.message, se?.message);
  return {
    product: p
      ? {
          id: p.id,
          title: p.title,
          tagline: p.tagline,
          description: p.description,
          features: strArr(p.features),
          includes: strArr(p.includes),
          coverUrl: publicAssetUrl(p.cover_path),
          hasPdf: !!p.pdf_path,
        }
      : null,
    payment: { upiId: s?.upi_id ?? "", payeeName: s?.payee_name ?? "", qrUrl: publicAssetUrl(s?.qr_path) },
    brand: process.env.NEXT_PUBLIC_BRAND_NAME || "Toon2D Guides",
    supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "",
  };
}
