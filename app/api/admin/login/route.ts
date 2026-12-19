import bcrypt from "bcryptjs";
import { z } from "zod";
import { cookies } from "next/headers";
import { db } from "@/lib/supabase";
import { ADMIN_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/auth";
import { allow, clientIp, json, readJson, tooMany } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(200) });
// Compared against when the email is unknown so response time doesn't reveal valid emails.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!(await allow(`login-ip:${ip}`, 900, 8))) return tooMany();
  const parsed = Body.safeParse(await readJson(req));
  if (!parsed.success) return json({ error: "Invalid email or password." }, 400);
  if (!(await allow(`login-email:${parsed.data.email}`, 900, 8))) return tooMany();

  const { data: admin } = await db().from("admin_users").select("id, email, password_hash").eq("email", parsed.data.email).maybeSingle();
  const valid = await bcrypt.compare(parsed.data.password, admin?.password_hash ?? DUMMY_HASH);
  if (!admin || !valid) return json({ error: "Invalid email or password." }, 401);

  cookies().set(ADMIN_COOKIE, await createSessionToken(admin.id, admin.email), sessionCookieOptions);
  return json({ ok: true });
}
