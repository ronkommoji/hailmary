import { NextRequest, NextResponse } from "next/server";
import { fetchSession, upsertSession } from "@/lib/db/sync";
import { buildDailyLogFromMeals } from "@/lib/db/mappers";
import { isSupabaseConfigured } from "@/lib/supabase/admin";
import type { UserProfile } from "@/lib/profile";
import type { MealEntry } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, reason: "supabase_unconfigured" },
      { status: 503 },
    );
  }

  const clientId = req.nextUrl.searchParams.get("clientId");
  if (!clientId) {
    return NextResponse.json({ error: "Missing clientId" }, { status: 400 });
  }

  try {
    const session = await fetchSession(clientId);
    return NextResponse.json({
      ok: true as const,
      profileId: session.profileId,
      profile: session.profile,
      dailyLog: buildDailyLogFromMeals(session.meals),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, reason: "supabase_unconfigured" },
      { status: 503 },
    );
  }

  let body: {
    clientId?: string;
    profile?: UserProfile;
    meals?: MealEntry[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const clientId = body.clientId?.trim();
  if (!clientId || !body.profile) {
    return NextResponse.json(
      { error: "Missing clientId or profile" },
      { status: 400 },
    );
  }

  try {
    await upsertSession(clientId, body.profile, body.meals ?? []);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
