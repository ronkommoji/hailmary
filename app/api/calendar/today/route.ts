import { NextRequest, NextResponse } from "next/server";
import { listCalendarEventsForLocalDay } from "@/lib/calendar-day";
import { fetchSession } from "@/lib/db/sync";
import { isSupabaseConfigured } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ events: [] });
  }

  const clientId = req.nextUrl.searchParams.get("clientId");
  if (!clientId) {
    return NextResponse.json({ error: "Missing clientId" }, { status: 400 });
  }

  try {
    const session = await fetchSession(clientId);
    const rows = await listCalendarEventsForLocalDay(
      session.profileId,
      session.profile.timezone,
    );
    const events = rows.map((e) => ({
      id: e.id,
      googleEventId: e.google_event_id,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      summary: e.summary,
      location: e.location,
    }));
    return NextResponse.json({ events });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
