import { NextRequest } from "next/server";

/** Shared secret for browser ↔ API meal sync (set HAILMARY_SYNC_SECRET in env). */
export function getSyncSecret(): string | undefined {
  return process.env.HAILMARY_SYNC_SECRET?.trim() || undefined;
}

export function verifySyncRequest(req: NextRequest): boolean {
  const expected = getSyncSecret();
  if (!expected) return false;
  const auth = req.headers.get("authorization");
  const bearer =
    auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length).trim() : null;
  return bearer === expected;
}
