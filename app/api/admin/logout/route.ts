import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/lib/auth";
import { json } from "@/lib/http";

export async function POST() {
  cookies().set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return json({ ok: true });
}
