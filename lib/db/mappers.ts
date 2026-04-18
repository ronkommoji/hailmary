import { buildDailyLog } from "@/lib/nutrition";
import type {
  ActivityLevel,
  PersonalityPreset,
  UserProfile,
} from "@/lib/profile";
import type { ProfileRow } from "@/lib/supabase/admin";
import type { DailyLog, Goal, MealEntry } from "@/lib/types";

function asGoal(g: string): Goal {
  if (g === "cut" || g === "bulk" || g === "maintain") return g;
  return "maintain";
}

function asActivity(a: string): ActivityLevel {
  const v = ["sedentary", "light", "moderate", "active", "athlete"] as const;
  return v.includes(a as ActivityLevel) ? (a as ActivityLevel) : "moderate";
}

function asPersonality(p: string): PersonalityPreset {
  const v = [
    "coach",
    "cheerleader",
    "scientist",
    "blunt",
    "warm",
    "custom",
  ] as const;
  return v.includes(p as PersonalityPreset) ? (p as PersonalityPreset) : "coach";
}

export function rowToUserProfile(row: ProfileRow): UserProfile {
  return {
    displayName: row.display_name ?? "",
    weightLbs: Number(row.weight_lbs),
    goal: asGoal(row.goal),
    activity: asActivity(row.activity),
    personalityPreset: asPersonality(row.personality_preset),
    personalityNotes: row.personality_notes ?? "",
    onboardingComplete: row.onboarding_complete,
    timezone: row.timezone || "America/Los_Angeles",
    phone: row.phone ?? "",
  };
}

export function userProfileToRow(
  p: UserProfile,
  extras: { protein_target_g?: number | null },
): Partial<ProfileRow> {
  return {
    display_name: p.displayName,
    weight_lbs: p.weightLbs,
    goal: p.goal,
    activity: p.activity,
    personality_preset: p.personalityPreset,
    personality_notes: p.personalityNotes,
    onboarding_complete: p.onboardingComplete,
    timezone: p.timezone,
    phone: p.phone?.trim() || null,
    ...(extras.protein_target_g !== undefined
      ? { protein_target_g: extras.protein_target_g }
      : {}),
    updated_at: new Date().toISOString(),
  };
}

export function mealRowToEntry(row: {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  logged_at: string;
  source: string;
}): MealEntry {
  const src = row.source === "image" || row.source === "imessage" ? row.source : "text";
  return {
    id: row.id,
    name: row.name,
    calories: Number(row.calories),
    protein: Number(row.protein),
    carbs: Number(row.carbs),
    fat: Number(row.fat),
    timestamp: row.logged_at,
    source: src as MealEntry["source"],
  };
}

export function entryToMealInsert(
  entry: MealEntry,
  profileId: string,
): Record<string, unknown> {
  return {
    id: entry.id,
    profile_id: profileId,
    name: entry.name,
    calories: entry.calories,
    protein: entry.protein,
    carbs: entry.carbs,
    fat: entry.fat,
    logged_at: entry.timestamp,
    source: entry.source,
  };
}

export function buildDailyLogFromMeals(meals: MealEntry[]): DailyLog {
  return buildDailyLog(meals);
}
