-- Cyber-Grid accounts: run once in the Supabase SQL editor (Project → SQL → New query).
-- Safe to run again: it only creates what is missing and resets the access rules.

-- One saved profile per player. Only the owner can read or change it.
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "own profile: read"   on public.profiles;
drop policy if exists "own profile: insert" on public.profiles;
drop policy if exists "own profile: update" on public.profiles;
drop policy if exists "own profile: delete" on public.profiles;
create policy "own profile: read"   on public.profiles for select using ((select auth.uid()) = user_id);
create policy "own profile: insert" on public.profiles for insert with check ((select auth.uid()) = user_id);
create policy "own profile: update" on public.profiles for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own profile: delete" on public.profiles for delete using ((select auth.uid()) = user_id);

-- Public leaderboard: anyone can read it; each player can only write their own row.
create table if not exists public.leaderboard (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  handle     text not null check (char_length(handle) between 1 and 24),
  bot_rig    text not null check (bot_rig in ('striker', 'aegis', 'chrono')),
  rank       int  not null default 1 check (rank between 1 and 100),
  mmr        int  not null default 1000 check (mmr between 0 and 5000),
  wins       int  not null default 0 check (wins >= 0),
  matches    int  not null default 0 check (matches >= wins),
  updated_at timestamptz not null default now()
);
create index if not exists leaderboard_top on public.leaderboard (rank desc, mmr desc);
alter table public.leaderboard enable row level security;
drop policy if exists "leaderboard: public read" on public.leaderboard;
drop policy if exists "leaderboard: own insert"  on public.leaderboard;
drop policy if exists "leaderboard: own update"  on public.leaderboard;
drop policy if exists "leaderboard: own delete"  on public.leaderboard;
create policy "leaderboard: public read" on public.leaderboard for select using (true);
create policy "leaderboard: own insert"  on public.leaderboard for insert with check ((select auth.uid()) = user_id);
create policy "leaderboard: own update"  on public.leaderboard for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "leaderboard: own delete"  on public.leaderboard for delete using ((select auth.uid()) = user_id);


-- Table access for the website (newer projects grant nothing by default).
-- Visitors may read the leaderboard; signed-in players reach rows only through the rules above.
grant select on public.leaderboard to anon, authenticated;
grant insert, update, delete on public.leaderboard to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
