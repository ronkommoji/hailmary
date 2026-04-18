import { NextRequest, NextResponse } from "next/server";
import { normalizePhoneE164 } from "@/lib/phone";
import { clearMealsInRange } from "@/lib/meal-repository";
import { getSyncSecret, verifySyncRequest } from "@/lib/sync-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!getSyncSecret()) {
    return NextResponse.json(
      { error: "Missing HAILMARY_SYNC_SECRET on the server." },
      { status: 503 },
    );
  }
  if (!verifySyncRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { phone?: string; from?: string; to?: string };
  try {
    body = (await req.json()) as { phone?: string; from?: string; to?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const phone = body.phone ? normalizePhoneE164(body.phone) : "";
  const { from, to } = body;
  if (!phone || !from || !to) {
    return NextResponse.json(
      { error: "Missing phone, from, or to (ISO timestamps)." },
      { status: 400 },
    );
  }

  try {
    await clearMealsInRange(phone, from, to);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
