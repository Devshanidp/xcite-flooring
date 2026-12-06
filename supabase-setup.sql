-- Run this ONCE in your Supabase SQL Editor (already applied to project honpejmrhibyxdkesrjd)

create table if not exists public.xcite_data (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz default now()
);

-- Single-user internal app, no auth: RLS on, with an open policy for the app key
alter table public.xcite_data enable row level security;
drop policy if exists "app full access" on public.xcite_data;
create policy "app full access" on public.xcite_data
  for all to anon, authenticated using (true) with check (true);

-- Live sync across devices (Supabase Realtime)
do $$ begin
  alter publication supabase_realtime add table public.xcite_data;
exception when duplicate_object then null; end $$;
