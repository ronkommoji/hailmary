-- Run in Supabase SQL Editor or via CLI. Requires pgcrypto for gen_random_uuid.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,
  phone text unique,
  display_name text not null default '',
  weight_lbs numeric not null default 170,
  goal text not null default 'maintain' check (goal in ('cut', 'maintain', 'bulk')),
  activity text not null default 'moderate',
  personality_preset text not null default 'coach',
  personality_notes text not null default '',
  onboarding_complete boolean not null default false,
  timezone text not null default 'America/Los_Angeles',
  protein_target_g numeric,
  quiet_hours jsonb not null default '{"start":"22:00","end":"07:00"}'::jsonb,
  opt_in_proactive boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_client_id on public.profiles (client_id);
create index if not exists idx_profiles_phone on public.profiles (phone);

create table if not exists public.meals (
  id uuid primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  calories numeric not null,
  protein numeric not null,
  carbs numeric not null,
  fat numeric not null,
  logged_at timestamptz not null,
  source text not null default 'text',
  created_at timestamptz not null default now()
);

create index if not exists idx_meals_profile_logged on public.meals (profile_id, logged_at);

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  google_event_id text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  summary text not null default '',
  location text,
  synced_at timestamptz not null default now(),
  unique (profile_id, google_event_id)
);

create index if not exists idx_calendar_profile_starts on public.calendar_events (profile_id, starts_at);

create table if not exists public.google_oauth (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  refresh_token_enc text not null,
  access_token_enc text,
  token_expiry timestamptz,
  scope text,
  updated_at timestamptz not null default now()
);

create table if not exists public.nudge_log (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  nudge_key text not null,
  channel text not null default 'sms',
  sent_at timestamptz not null default now(),
  unique (profile_id, nudge_key)
);

create index if not exists idx_nudge_profile_sent on public.nudge_log (profile_id, sent_at);
