-- Run in Supabase SQL editor when using cloud storage (optional).
-- Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in server env.

create table if not exists public.meal_entries (
  id text primary key,
  user_phone text not null,
  name text not null,
  calories int not null,
  protein double precision not null,
  carbs double precision not null,
  fat double precision not null,
  logged_at timestamptz not null,
  source text not null check (source in ('image', 'text', 'imessage'))
);

create index if not exists meal_entries_phone_logged_at
  on public.meal_entries (user_phone, logged_at desc);
