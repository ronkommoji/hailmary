import { getDayBoundsUtc } from "@/lib/day-bounds";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { CalendarEventRow } from "@/lib/supabase/admin";

/** Events that overlap the user's local calendar day [start, end). */
export async function listCalendarEventsForLocalDay(
  profileId: string,
  timezone: string,
  date: Date = new Date(),
): Promise<CalendarEventRow[]> {
  const { startUtc, endUtc } = getDayBoundsUtc(timezone, date);
  const sb = createSupabaseAdmin();
  const { data, error } = await sb
    .from("calendar_events")
    .select("*")
    .eq("profile_id", profileId)
    .lt("starts_at", endUtc.toISOString())
    .gt("ends_at", startUtc.toISOString())
    .order("starts_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CalendarEventRow[];
}
