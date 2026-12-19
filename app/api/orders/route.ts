import { z } from "zod";
import { db } from "@/lib/supabase";
import { allow, clientIp, json, readJson, tooMany } from "@/lib/http";
import { hashToken, newOrderCode, newToken } from "@/lib/tokens";

export const dynamic = "force-dynamic";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254) });

export async function POST(req: Request) {
  if (!(await allow(`order:${clientIp(req)}`, 600, 8))) return tooMany();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Please enter a valid email address." }, 400);

  // The price is NEVER read from the request: the database fixes every order at 9900 paise.
  const { data: product } = await db().from("products").select("id, pdf_path").eq("active", true).limit(1).maybeSingle();
  if (!product || !product.pdf_path) return json({ error: "This product is not available right now." }, 503);

  const token = newToken();
  for (let i = 0; i < 5; i++) {
    const code = newOrderCode();
    const { error } = await db().from("orders").insert({
      order_code: code,
      product_id: product.id,
      email: parsed.data.email,
      access_token_hash: hashToken(token),
    });
    if (!error) return json({ code, token });
    if (error.code !== "23505") {
      console.error("create order failed", error.message);
      return json({ error: "Could not create your order. Please try again." }, 500);
    }
  }
  return json({ error: "Could not create your order. Please try again." }, 500);
}
