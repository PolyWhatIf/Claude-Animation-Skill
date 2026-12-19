import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const BUCKET_PDF = "private-pdfs";
export const BUCKET_PUBLIC = "public-assets";

let client: SupabaseClient | null = null;

/** Service-role client. Server only: bypasses RLS, so every caller must authorise first. */
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase environment variables are missing.");
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
  }
  return client;
}

export function publicAssetUrl(path?: string | null): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET_PUBLIC}/${path}`;
}
