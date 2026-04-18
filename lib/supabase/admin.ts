import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let _admin: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

/** Server-only Supabase client with service role (bypasses RLS). */
export function createSupabaseAdmin(): SupabaseClient {
  if (_admin) return _admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  _admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return _admin;
}

export type ProfileRow = {
  id: string;
  client_id: string | null;
  phone: string | null;
  display_name: string;
  weight_lbs: number;
  goal: string;
  activity: string;
  personality_preset: string;
  personality_notes: string;
  onboarding_complete: boolean;
  timezone: string;
  protein_target_g: number | null;
  quiet_hours: { start?: string; end?: string } | null;
  opt_in_proactive: boolean;
  created_at: string;
  updated_at: string;
};

export type MealRow = {
  id: string;
  profile_id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  logged_at: string;
  source: string;
};

export type CalendarEventRow = {
  id: string;
  profile_id: string;
  google_event_id: string;
  starts_at: string;
  ends_at: string;
  summary: string;
  location: string | null;
  synced_at: string;
};
