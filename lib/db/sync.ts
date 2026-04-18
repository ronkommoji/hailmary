import { getDayBoundsUtc } from "@/lib/day-bounds";
import {
  entryToMealInsert,
  mealRowToEntry,
  rowToUserProfile,
  userProfileToRow,
} from "@/lib/db/mappers";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { UserProfile } from "@/lib/profile";
import type { MealEntry } from "@/lib/types";

export async function getOrCreateProfileByClientId(clientId: string) {
  const sb = createSupabaseAdmin();
  const { data: existing, error: selErr } = await sb
    .from("profiles")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();
  if (selErr) throw selErr;
  if (existing) return existing;

  const { data: created, error: insErr } = await sb
    .from("profiles")
    .insert({ client_id: clientId })
    .select("*")
    .single();
  if (insErr) throw insErr;
  return created;
}

export async function fetchSession(clientId: string) {
  const row = await getOrCreateProfileByClientId(clientId);
  const sb = createSupabaseAdmin();
  const { startUtc, endUtc } = getDayBoundsUtc(row.timezone);

  const { data: mealRows, error: mErr } = await sb
    .from("meals")
    .select("*")
    .eq("profile_id", row.id)
    .gte("logged_at", startUtc.toISOString())
    .lte("logged_at", endUtc.toISOString())
    .order("logged_at", { ascending: true });
  if (mErr) throw mErr;

  const meals = (mealRows ?? []).map((r) =>
    mealRowToEntry({
      id: r.id,
      name: r.name,
      calories: Number(r.calories),
      protein: Number(r.protein),
      carbs: Number(r.carbs),
      fat: Number(r.fat),
      logged_at: r.logged_at,
      source: r.source,
    }),
  );

  return {
    profileId: row.id as string,
    profile: rowToUserProfile(row),
    timezone: row.timezone as string,
    meals,
  };
}

export async function upsertSession(
  clientId: string,
  profile: UserProfile,
  meals: MealEntry[],
) {
  const row = await getOrCreateProfileByClientId(clientId);
  const sb = createSupabaseAdmin();
  const { startUtc, endUtc } = getDayBoundsUtc(profile.timezone);

  const patch = userProfileToRow(profile, {});

  const { error: pErr } = await sb
    .from("profiles")
    .update(patch)
    .eq("id", row.id);
  if (pErr) throw pErr;

  const { data: existingDay } = await sb
    .from("meals")
    .select("id")
    .eq("profile_id", row.id)
    .gte("logged_at", startUtc.toISOString())
    .lte("logged_at", endUtc.toISOString());

  const existingIds = new Set((existingDay ?? []).map((r) => r.id as string));
  const incomingIds = new Set(meals.map((m) => m.id));

  for (const id of existingIds) {
    if (!incomingIds.has(id)) {
      await sb.from("meals").delete().eq("id", id);
    }
  }

  for (const m of meals) {
    const payload = entryToMealInsert(m, row.id);
    const { error: uErr } = await sb.from("meals").upsert(payload, {
      onConflict: "id",
    });
    if (uErr) throw uErr;
  }

  return { profileId: row.id as string };
}
