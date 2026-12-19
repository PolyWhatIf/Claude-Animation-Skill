import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "crypto";

export const ORDER_CODE_RE = /^ORD-[A-HJ-NP-Z2-9]{8}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O/1/I

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export function newOrderCode(): string {
  let s = "";
  for (const b of randomBytes(8)) s += ALPHABET[b % 32];
  return `ORD-${s}`;
}

export function safeEqualHex(a: string, b: string): boolean {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && timingSafeEqual(A, B);
}
