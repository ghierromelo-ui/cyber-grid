-- Cyber-Grid live PvP: matchmaking, a shared action log, agreed results and an Elo rating.
-- Both players run the same deterministic engine from the seed and the ordered action log.
-- Players never write tables directly: every change goes through the functions below,
-- which take the seat from auth.uid(). Safe to run again.

-- The global leaderboard accepts every Rig (it predates SALVAGE-04, ZENITH-05 and TORCH-23).
alter table public.leaderboard drop constraint if exists leaderboard_bot_rig_check;
alter table public.leaderboard add constraint leaderboard_bot_rig_check check (bot_rig in ('striker', 'aegis', 'chrono', 'salvage', 'zenith', 'torch', 'lobo', 'crux'));

create table if not exists public.pvp_ratings (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  handle     text not null check (char_length(handle) between 1 and 24),
  rig        text not null check (rig in ('striker', 'aegis', 'chrono', 'salvage', 'zenith', 'torch', 'lobo', 'crux')),
  rating     int  not null default 1000 check (rating between 0 and 5000),
  wins       int  not null default 0 check (wins >= 0),
  losses     int  not null default 0 check (losses >= 0),
  draws      int  not null default 0 check (draws >= 0),
  matches    int  not null default 0 check (matches >= 0),
  best       int  not null default 1000,
  updated_at timestamptz not null default now()
);
-- Tables made before TORCH-23: widen the Rig list in place (create table if not exists skips them).
alter table public.pvp_ratings drop constraint if exists pvp_ratings_rig_check;
alter table public.pvp_ratings add constraint pvp_ratings_rig_check check (rig in ('striker', 'aegis', 'chrono', 'salvage', 'zenith', 'torch', 'lobo', 'crux'));
create index if not exists pvp_ratings_top on public.pvp_ratings (rating desc) where matches > 0;

create table if not exists public.pvp_queue (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  handle     text not null check (char_length(handle) between 1 and 24),
  loadout    jsonb not null,
  rating     int not null default 1000,
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now()
);

create table if not exists public.pvp_matches (
  id          uuid primary key default gen_random_uuid(),
  code        text unique,
  status      text not null default 'waiting' check (status in ('waiting', 'active', 'done', 'disputed', 'abandoned')),
  ranked      boolean not null default true,
  seed        bigint not null,
  p1          uuid not null references auth.users (id) on delete cascade,
  p2          uuid references auth.users (id) on delete cascade,
  p1_name     text not null,
  p2_name     text,
  p1_loadout  jsonb not null,
  p2_loadout  jsonb,
  p1_rating   int not null default 1000,
  p2_rating   int,
  p1_seen     timestamptz not null default now(),
  p2_seen     timestamptz,
  p1_report   jsonb,
  p2_report   jsonb,
  winner      text check (winner in ('p1', 'p2', 'draw')),
  delta       jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pvp_matches_p1 on public.pvp_matches (p1, created_at desc);
create index if not exists pvp_matches_p2 on public.pvp_matches (p2, created_at desc);

create table if not exists public.pvp_actions (
  seq        bigint generated always as identity primary key,
  match_id   uuid not null references public.pvp_matches (id) on delete cascade,
  seat       text not null check (seat in ('p1', 'p2')),
  turn       int  not null check (turn between 1 and 10),
  kind       text not null check (kind in ('turn', 'flush', 'oc', 'ans', 'dc')),
  payload    jsonb not null default '{}'::jsonb check (pg_column_size(payload) < 4000),
  created_at timestamptz not null default now()
);
create index if not exists pvp_actions_match on public.pvp_actions (match_id, seq);
create unique index if not exists pvp_actions_one_turn on public.pvp_actions (match_id, seat, turn) where kind = 'turn';

-- ── Helpers ──
create or replace function public.pvp_seat(m public.pvp_matches) returns text
language sql stable set search_path = '' as $$
  select case when (select auth.uid()) = m.p1 then 'p1' when (select auth.uid()) = m.p2 then 'p2' else null end;
$$;

-- A player sees every action of their match, except the Rival's locked turn until they have locked theirs too.
create or replace function public.pvp_visible(a_match uuid, a_seat text, a_kind text, a_turn int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.pvp_matches m
    where m.id = a_match and (select auth.uid()) in (m.p1, m.p2)
      and (a_kind <> 'turn'
        or a_seat = (case when (select auth.uid()) = m.p1 then 'p1' else 'p2' end)
        or exists (select 1 from public.pvp_actions b where b.match_id = a_match and b.kind = 'turn' and b.turn = a_turn
                   and b.seat = (case when (select auth.uid()) = m.p1 then 'p1' else 'p2' end)))
  );
$$;

alter table public.pvp_ratings enable row level security;
alter table public.pvp_queue   enable row level security;
alter table public.pvp_matches enable row level security;
alter table public.pvp_actions enable row level security;
drop policy if exists "pvp ratings: public read" on public.pvp_ratings;
create policy "pvp ratings: public read" on public.pvp_ratings for select using (true);
drop policy if exists "pvp matches: players read" on public.pvp_matches;
create policy "pvp matches: players read" on public.pvp_matches for select using ((select auth.uid()) in (p1, p2));
drop policy if exists "pvp actions: players read" on public.pvp_actions;
create policy "pvp actions: players read" on public.pvp_actions for select using (public.pvp_visible(match_id, seat, kind, turn));
-- pvp_queue: no policies (only the functions touch it).

revoke all on public.pvp_ratings, public.pvp_queue, public.pvp_matches, public.pvp_actions from anon, authenticated;
grant select on public.pvp_ratings to anon, authenticated;
grant select on public.pvp_matches, public.pvp_actions to authenticated;

-- ── Matchmaking ──
create or replace function public.pvp_clean_name(h text) returns text
language sql immutable set search_path = '' as $$ select left(coalesce(nullif(btrim(h), ''), 'Player'), 24); $$;

create or replace function public.pvp_check_loadout(l jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(l) <> 'object' or (l->>'rig') not in ('striker', 'aegis', 'chrono', 'salvage', 'zenith', 'torch', 'lobo', 'crux')
     or jsonb_typeof(l->'neutrals') <> 'array' or jsonb_array_length(l->'neutrals') > 20 then
    raise exception 'bad loadout';
  end if;
end $$;

-- Quick Match: join the queue, or pair with the longest-waiting player. Call it every few seconds while searching:
-- it keeps your place, and returns your match as soon as someone pairs with you.
create or replace function public.pvp_find(p_handle text, p_loadout jsonb) returns public.pvp_matches
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m public.pvp_matches;
  q public.pvp_queue;
  r int;
begin
  if me is null then raise exception 'sign in to play PvP'; end if;
  perform public.pvp_check_loadout(p_loadout);
  perform pg_advisory_xact_lock(7340021); -- one matchmaking call at a time: no double pairing
  -- Already paired (someone picked you from the queue, or a match is still running)?
  select * into m from public.pvp_matches
    where status = 'active' and (p1 = me or p2 = me) and updated_at > now() - interval '3 minutes'
    order by created_at desc limit 1;
  if found then delete from public.pvp_queue where user_id = me; return m; end if;
  delete from public.pvp_queue where seen_at < now() - interval '20 seconds';
  select coalesce((select rating from public.pvp_ratings where user_id = me), 1000) into r;
  select * into q from public.pvp_queue where user_id <> me order by created_at limit 1 for update skip locked;
  if found then
    insert into public.pvp_matches (status, ranked, seed, p1, p2, p1_name, p2_name, p1_loadout, p2_loadout, p1_rating, p2_rating, p2_seen)
    values ('active', true, floor(random() * 2147483647)::bigint, q.user_id, me, q.handle, public.pvp_clean_name(p_handle), q.loadout, p_loadout, q.rating, r, now())
    returning * into m;
    delete from public.pvp_queue where user_id in (q.user_id, me);
    return m;
  end if;
  insert into public.pvp_queue (user_id, handle, loadout, rating) values (me, public.pvp_clean_name(p_handle), p_loadout, r)
  on conflict (user_id) do update set handle = excluded.handle, loadout = excluded.loadout, rating = excluded.rating, seen_at = now();
  return null;
end $$;

create or replace function public.pvp_cancel() returns void
language sql security definer set search_path = '' as $$
  delete from public.pvp_queue where user_id = auth.uid();
  update public.pvp_matches set status = 'abandoned', updated_at = now() where p1 = auth.uid() and status = 'waiting';
$$;

-- Challenge a friend: an unranked lobby with a short code.
create or replace function public.pvp_challenge(p_handle text, p_loadout jsonb) returns public.pvp_matches
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.pvp_matches; c text; alpha text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; i int;
begin
  if me is null then raise exception 'sign in to play PvP'; end if;
  perform public.pvp_check_loadout(p_loadout);
  update public.pvp_matches set status = 'abandoned', updated_at = now() where p1 = me and status = 'waiting';
  loop
    c := '';
    for i in 1..6 loop c := c || substr(alpha, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.pvp_matches where code = c);
  end loop;
  insert into public.pvp_matches (code, status, ranked, seed, p1, p1_name, p1_loadout)
  values (c, 'waiting', false, floor(random() * 2147483647)::bigint, me, public.pvp_clean_name(p_handle), p_loadout)
  returning * into m;
  return m;
end $$;

create or replace function public.pvp_join(p_code text, p_handle text, p_loadout jsonb) returns public.pvp_matches
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.pvp_matches;
begin
  if me is null then raise exception 'sign in to play PvP'; end if;
  perform public.pvp_check_loadout(p_loadout);
  update public.pvp_matches set p2 = me, p2_name = public.pvp_clean_name(p_handle), p2_loadout = p_loadout, p2_seen = now(),
    status = 'active', updated_at = now()
  where code = upper(btrim(p_code)) and status = 'waiting' and p1 <> me and created_at > now() - interval '30 minutes'
  returning * into m;
  if not found then raise exception 'no open lobby with that code'; end if;
  return m;
end $$;

-- Your newest match (a waiting lobby you host, or an active match), for polling while you wait.
create or replace function public.pvp_current() returns public.pvp_matches
language sql security definer set search_path = '' as $$
  select * from public.pvp_matches where (p1 = auth.uid() or p2 = auth.uid()) and status in ('waiting', 'active')
  order by created_at desc limit 1;
$$;

-- ── Playing ──
create or replace function public.pvp_act(p_match uuid, p_kind text, p_turn int, p_payload jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare m public.pvp_matches; s text; n bigint;
begin
  select * into m from public.pvp_matches where id = p_match for update;
  s := public.pvp_seat(m);
  if s is null then raise exception 'not your match'; end if;
  if m.status <> 'active' then raise exception 'match is over'; end if;
  insert into public.pvp_actions (match_id, seat, turn, kind, payload) values (p_match, s, p_turn, p_kind, coalesce(p_payload, '{}'::jsonb))
  on conflict do nothing returning seq into n;
  if s = 'p1' then update public.pvp_matches set p1_seen = now(), updated_at = now() where id = p_match;
  else update public.pvp_matches set p2_seen = now(), updated_at = now() where id = p_match; end if;
  return n;
end $$;

create or replace function public.pvp_ping(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.pvp_matches; s text;
begin
  select * into m from public.pvp_matches where id = p_match;
  s := public.pvp_seat(m);
  if s = 'p1' then update public.pvp_matches set p1_seen = now() where id = p_match and status = 'active';
  elsif s = 'p2' then update public.pvp_matches set p2_seen = now() where id = p_match and status = 'active'; end if;
end $$;

-- Elo for a finished ranked match: K = 32, both rows created on first match.
create or replace function public.pvp_rate(m public.pvp_matches) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ra int; rb int; ea float; sa float; da int;
begin
  insert into public.pvp_ratings (user_id, handle, rig) values (m.p1, m.p1_name, m.p1_loadout->>'rig')
    on conflict (user_id) do update set handle = excluded.handle, rig = excluded.rig;
  insert into public.pvp_ratings (user_id, handle, rig) values (m.p2, m.p2_name, m.p2_loadout->>'rig')
    on conflict (user_id) do update set handle = excluded.handle, rig = excluded.rig;
  select rating into ra from public.pvp_ratings where user_id = m.p1;
  select rating into rb from public.pvp_ratings where user_id = m.p2;
  ea := 1 / (1 + power(10, (rb - ra) / 400.0));
  sa := case m.winner when 'p1' then 1 when 'p2' then 0 else 0.5 end;
  da := round(32 * (sa - ea));
  if not m.ranked then da := 0; end if;
  update public.pvp_ratings set rating = greatest(0, rating + da), best = greatest(best, rating + da), matches = matches + 1,
    wins = wins + (m.winner = 'p1')::int, losses = losses + (m.winner = 'p2')::int, draws = draws + (m.winner = 'draw')::int, updated_at = now()
    where user_id = m.p1;
  update public.pvp_ratings set rating = greatest(0, rating - da), best = greatest(best, rating - da), matches = matches + 1,
    wins = wins + (m.winner = 'p2')::int, losses = losses + (m.winner = 'p1')::int, draws = draws + (m.winner = 'draw')::int, updated_at = now()
    where user_id = m.p2;
  return jsonb_build_object('p1', da, 'p2', -da, 'p1_rating', ra + da, 'p2_rating', rb - da);
end $$;

-- Each player reports the result their engine reached. When both agree the match is settled (and rated);
-- if they disagree it is marked disputed and nobody's rating moves.
create or replace function public.pvp_report(p_match uuid, p_winner text, p_scores jsonb) returns public.pvp_matches
language plpgsql security definer set search_path = '' as $$
declare m public.pvp_matches; s text; rep jsonb;
begin
  if p_winner not in ('p1', 'p2', 'draw') then raise exception 'bad winner'; end if;
  select * into m from public.pvp_matches where id = p_match for update;
  s := public.pvp_seat(m);
  if s is null then raise exception 'not your match'; end if;
  if m.status <> 'active' then return m; end if;
  rep := jsonb_build_object('winner', p_winner, 'scores', p_scores);
  if s = 'p1' then update public.pvp_matches set p1_report = rep, p1_seen = now(), updated_at = now() where id = p_match returning * into m;
  else update public.pvp_matches set p2_report = rep, p2_seen = now(), updated_at = now() where id = p_match returning * into m; end if;
  if m.p1_report is not null and m.p2_report is not null then
    if m.p1_report->>'winner' = m.p2_report->>'winner' then
      update public.pvp_matches set status = 'done', winner = p_winner, updated_at = now() where id = p_match returning * into m;
      update public.pvp_matches set delta = public.pvp_rate(m) where id = p_match returning * into m;
    else
      update public.pvp_matches set status = 'disputed', updated_at = now() where id = p_match returning * into m;
    end if;
  end if;
  return m;
end $$;

-- The Rival has gone quiet for 90 seconds in an active match: you win by forfeit.
create or replace function public.pvp_claim(p_match uuid) returns public.pvp_matches
language plpgsql security definer set search_path = '' as $$
declare m public.pvp_matches; s text; their timestamptz;
begin
  select * into m from public.pvp_matches where id = p_match for update;
  s := public.pvp_seat(m);
  if s is null then raise exception 'not your match'; end if;
  if m.status <> 'active' then return m; end if;
  their := case when s = 'p1' then m.p2_seen else m.p1_seen end;
  if their > now() - interval '90 seconds' then raise exception 'your Rival is still connected'; end if;
  update public.pvp_matches set status = 'done', winner = s, updated_at = now(),
    p1_report = coalesce(p1_report, jsonb_build_object('winner', s, 'forfeit', true)),
    p2_report = coalesce(p2_report, jsonb_build_object('winner', s, 'forfeit', true))
    where id = p_match returning * into m;
  update public.pvp_matches set delta = public.pvp_rate(m) where id = p_match returning * into m;
  return m;
end $$;

revoke all on function public.pvp_visible(uuid, text, text, int), public.pvp_rate(public.pvp_matches) from public, anon, authenticated;
grant execute on function public.pvp_visible(uuid, text, text, int) to authenticated;
revoke all on function public.pvp_find(text, jsonb), public.pvp_cancel(), public.pvp_challenge(text, jsonb), public.pvp_join(text, text, jsonb),
  public.pvp_current(), public.pvp_act(uuid, text, int, jsonb), public.pvp_ping(uuid), public.pvp_report(uuid, text, jsonb), public.pvp_claim(uuid) from public, anon;
grant execute on function public.pvp_find(text, jsonb), public.pvp_cancel(), public.pvp_challenge(text, jsonb), public.pvp_join(text, text, jsonb),
  public.pvp_current(), public.pvp_act(uuid, text, int, jsonb), public.pvp_ping(uuid), public.pvp_report(uuid, text, jsonb), public.pvp_claim(uuid) to authenticated;
