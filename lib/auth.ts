import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "./supabase";

export const ADMIN_COOKIE = "admin_session";
const TTL_SECONDS = 60 * 60 * 12;

const secret = () => {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("ADMIN_SESSION_SECRET must be set to a random string of 32+ characters.");
  return new TextEncoder().encode(s);
};

export async function createSessionToken(adminId: string, email: string) {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(adminId)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(secret());
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: TTL_SECONDS,
};

async function readSession(): Promise<{ id: string; email: string } | null> {
  const token = cookies().get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { id: payload.sub, email: String(payload.email ?? "") };
  } catch {
    return null;
  }
}

/** Use at the top of every admin route handler (defence in depth on top of middleware). */
export async function requireAdmin(): Promise<{ id: string; email: string } | null> {
  const s = await readSession();
  if (!s) return null;
  // Deleting a row from admin_users instantly revokes that admin's sessions.
  const { data } = await db().from("admin_users").select("id").eq("id", s.id).maybeSingle();
  return data ? s : null;
}

/** For server-rendered admin pages. */
export async function getAdminSession() {
  return requireAdmin();
}
