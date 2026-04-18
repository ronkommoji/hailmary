import type { NextRequest } from "next/server";

/** Vercel Cron and manual runs should send `Authorization: Bearer <CRON_SECRET>`. */
export function verifyCronRequest(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const auth = req.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}
