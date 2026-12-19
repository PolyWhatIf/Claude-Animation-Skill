import "server-only";
import { NextResponse } from "next/server";
import { db } from "./supabase";

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function clientIp(req: Request): string {
  const f = req.headers.get("x-forwarded-for");
  return f?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/** Fixed-window rate limit backed by Postgres (works across serverless instances). Fails closed. */
export async function allow(key: string, windowSec: number, max: number): Promise<boolean> {
  const { data, error } = await db().rpc("rate_limit_hit", { p_key: key, p_window: windowSec, p_max: max });
  if (error) {
    console.error("rate_limit_hit failed", error.message);
    return false;
  }
  return data === true;
}

export const tooMany = () => json({ error: "Too many requests. Please wait a bit and try again." }, 429);
