-- AETHER LINK schema. Applied to the Supabase project "aether-link" as migration aether_link_initial.
-- Every player signs in anonymously (role "authenticated"). XP, squads and invite codes are written
-- only by the functions at the bottom, so a client cannot give itself XP or join a team without its code.
-- Dates come from the phone (its local day), never from the server clock: Thailand is UTC+7.

create schema if not exists private;

-- Tables --------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'เพื่อน' check (char_length(display_name) between 1 and 32),
  interests text[] not null default '{}',
  daily_goal_minutes integer not null default 60 check (daily_goal_minutes between 1 and 1440),
  app_name text not null default 'โซเชียล' check (char_length(app_name) between 1 and 32),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);

create table public.usage_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  app_name text not null check (char_length(app_name) between 1 and 32),
  minutes integer not null check (minutes between 0 and 1440),
  updated_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table public.quests (
  id text primary key,
  title text not null,
  interest text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  xp_reward integer not null check (xp_reward >= 0),
  is_active boolean not null default true
);

create table public.squads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 32),
  invite_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);
create index squads_owner_id_idx on public.squads (owner_id);

create table public.squad_members (
  squad_id uuid not null references public.squads(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade, -- one team per player
  joined_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);

create table public.quest_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_id text references public.quests(id) on delete set null,
  squad_id uuid references public.squads(id) on delete set null,
  title text not null,
  xp_earned integer not null check (xp_earned >= 0),
  completed_on date not null,
  completed_at timestamptz not null default now()
);
create index quest_completions_user_day_idx on public.quest_completions (user_id, completed_on);
create index quest_completions_squad_day_idx on public.quest_completions (squad_id, completed_on);
create index quest_completions_quest_id_idx on public.quest_completions (quest_id);

-- The same six quests as quests.ts (ids and XP must match).
insert into public.quests (id, title, interest, duration_minutes, xp_reward) values
  ('sketch', 'วาดของใกล้ตัว', 'Art', 15, 20),
  ('walk', 'ออกไปเดินเล่น', 'Walking', 15, 20),
  ('read', 'อ่านหนังสือ', 'Reading', 15, 20),
  ('music', 'ฟังหรือเล่นเพลง', 'Music', 15, 20),
  ('cook', 'ทำของกินง่าย ๆ', 'Cooking', 15, 20),
  ('move', 'ยืดเส้นยืดสาย', 'Sport', 10, 15);

-- Who may touch what -------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.usage_logs enable row level security;
alter table public.quests enable row level security;
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.quest_completions enable row level security;

revoke all on public.profiles, public.usage_logs, public.quests, public.squads, public.squad_members, public.quest_completions from anon;
revoke insert, update, delete on public.profiles, public.quests, public.squads, public.squad_members, public.quest_completions from authenticated;
-- A player edits their own settings, never their XP.
grant update (display_name, interests, daily_goal_minutes, app_name) on public.profiles to authenticated;

create function private.is_squad_member(check_squad_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.squad_members
    where squad_id = check_squad_id and user_id = (select auth.uid())
  );
$$;
grant usage on schema private to authenticated;
revoke execute on function private.is_squad_member(uuid) from public, anon;
grant execute on function private.is_squad_member(uuid) to authenticated;

create policy "Players read their profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "Players edit their profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "Players manage their usage" on public.usage_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Active quests are readable" on public.quests for select to authenticated using (is_active);
create policy "Members read their squad" on public.squads for select to authenticated using (private.is_squad_member(id));
create policy "Members read their squad members" on public.squad_members for select to authenticated using (private.is_squad_member(squad_id));
create policy "Players read their completions" on public.quest_completions for select to authenticated using ((select auth.uid()) = user_id);

-- A profile row for every new player.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Functions the app calls ----------------------------------------------------------------------------
-- Errors are raised with these messages so the app can show the right Thai text:
-- not_signed_in, already_in_squad, squad_not_found, invalid_name, quest_not_found, invalid_date, daily_limit

create function public.get_my_squad(on_date date)
returns table (id uuid, name text, invite_code text, xp integer, today_xp integer, member_count integer, is_owner boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.invite_code, s.xp,
    coalesce((select sum(c.xp_earned) from public.quest_completions c where c.squad_id = s.id and c.completed_on = on_date), 0)::integer,
    (select count(*) from public.squad_members m2 where m2.squad_id = s.id)::integer,
    s.owner_id = (select auth.uid())
  from public.squad_members m
  join public.squads s on s.id = m.squad_id
  where m.user_id = (select auth.uid());
$$;

create function public.create_squad(squad_name text, on_date date)
returns table (id uuid, name text, invite_code text, xp integer, today_xp integer, member_count integer, is_owner boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean_name text := btrim(squad_name);
  code text;
  new_id uuid;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 32 then raise exception 'invalid_name'; end if;
  if exists (select 1 from public.squad_members where user_id = uid) then raise exception 'already_in_squad'; end if;
  loop
    code := 'AETHER-' || (
      select string_agg(substr(alphabet, 1 + floor(random() * 32)::int, 1), '')
      from generate_series(1, 6)
    );
    exit when not exists (select 1 from public.squads s where s.invite_code = code);
  end loop;
  insert into public.squads (name, invite_code, owner_id) values (clean_name, code, uid) returning squads.id into new_id;
  insert into public.squad_members (squad_id, user_id) values (new_id, uid);
  return query select * from public.get_my_squad(on_date);
end;
$$;

create function public.join_squad_by_code(code text, on_date date)
returns table (id uuid, name text, invite_code text, xp integer, today_xp integer, member_count integer, is_owner boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  target uuid;
  current_squad uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select s.id into target from public.squads s where s.invite_code = upper(btrim(code));
  if target is null then raise exception 'squad_not_found'; end if;
  select m.squad_id into current_squad from public.squad_members m where m.user_id = uid;
  if current_squad is not null and current_squad <> target then raise exception 'already_in_squad'; end if;
  if current_squad is null then
    insert into public.squad_members (squad_id, user_id) values (target, uid);
  end if;
  return query select * from public.get_my_squad(on_date);
end;
$$;

create function public.leave_squad()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  left_squad uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  delete from public.squad_members where user_id = uid returning squad_id into left_squad;
  if left_squad is not null and not exists (select 1 from public.squad_members where squad_id = left_squad) then
    delete from public.squads where id = left_squad;
  end if;
end;
$$;

create function public.complete_quest(quest_id text, on_date date)
returns table (xp_earned integer, total_xp integer, squad_bonus integer, squad_xp integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q public.quests;
  my_squad uuid;
  bonus integer := 0;
  earned integer;
  new_total integer;
  new_squad_xp integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  -- The phone's day may differ from the server's by the time zone, never by more.
  if on_date not between current_date - 1 and current_date + 1 then raise exception 'invalid_date'; end if;
  select * into q from public.quests where quests.id = complete_quest.quest_id and is_active;
  if q.id is null then raise exception 'quest_not_found'; end if;
  if (select count(*) from public.quest_completions c where c.user_id = uid and c.completed_on = on_date) >= 20 then
    raise exception 'daily_limit';
  end if;
  select m.squad_id into my_squad from public.squad_members m where m.user_id = uid;
  if my_squad is not null then bonus := 10; end if;
  earned := q.xp_reward + bonus;
  insert into public.quest_completions (user_id, quest_id, squad_id, title, xp_earned, completed_on)
    values (uid, q.id, my_squad, q.title, earned, on_date);
  update public.profiles p set xp = p.xp + earned where p.id = uid returning p.xp into new_total;
  if my_squad is not null then
    update public.squads s set xp = s.xp + earned where s.id = my_squad returning s.xp into new_squad_xp;
  end if;
  return query select earned, coalesce(new_total, 0), bonus, new_squad_xp;
end;
$$;

revoke execute on function public.get_my_squad(date), public.create_squad(text, date), public.join_squad_by_code(text, date), public.leave_squad(), public.complete_quest(text, date) from public, anon;
grant execute on function public.get_my_squad(date), public.create_squad(text, date), public.join_squad_by_code(text, date), public.leave_squad(), public.complete_quest(text, date) to authenticated;

-- Plan and friends-now (same statements as plan-and-friends.sql, without its check query) ----
-- The player's plan: what usually starts the scrolling, and the quest they will do instead.
-- Private to the player; teammates never see the trigger.
alter table public.profiles
  add column if not exists scroll_trigger text check (scroll_trigger in ('bored', 'bedtime', 'waiting', 'stressed', 'nothing')),
  add column if not exists plan_quest_id text references public.quests(id) on delete set null;
grant update (scroll_trigger, plan_quest_id) on public.profiles to authenticated;
create index if not exists profiles_plan_quest_id_idx on public.profiles (plan_quest_id);

-- One running quest per player. No direct access: only the functions below read or write it.
create table if not exists public.quest_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  quest_id text not null references public.quests(id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null
);
create index if not exists quest_sessions_quest_id_idx on public.quest_sessions (quest_id);
alter table public.quest_sessions enable row level security;
revoke all on public.quest_sessions from anon, authenticated;

create or replace function public.start_quest_session(quest_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  minutes integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select q.duration_minutes into minutes from public.quests q where q.id = start_quest_session.quest_id and q.is_active;
  if minutes is null then raise exception 'quest_not_found'; end if;
  insert into public.quest_sessions as s (user_id, quest_id, started_at, ends_at)
    values (uid, start_quest_session.quest_id, now(), now() + make_interval(mins => minutes))
  on conflict (user_id) do update
    set quest_id = excluded.quest_id, started_at = excluded.started_at, ends_at = excluded.ends_at;
end;
$$;

create or replace function public.stop_quest_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  delete from public.quest_sessions s where s.user_id = (select auth.uid());
end;
$$;

-- How many OTHER members of my team are doing each quest right now.
-- latest_started changes when someone new starts, so a dismissed invite can appear again.
create or replace function public.get_squad_now()
returns table (quest_id text, friend_count integer, latest_started timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.quest_id, count(*)::integer, max(s.started_at)
  from public.squad_members me
  join public.squad_members other on other.squad_id = me.squad_id and other.user_id <> me.user_id
  join public.quest_sessions s on s.user_id = other.user_id and s.ends_at > now()
  where me.user_id = (select auth.uid())
  group by s.quest_id
  order by max(s.started_at) desc;
$$;

revoke execute on function public.start_quest_session(text), public.stop_quest_session(), public.get_squad_now() from public, anon;
grant execute on function public.start_quest_session(text), public.stop_quest_session(), public.get_squad_now() to authenticated;


-- Levels, badges, looks and timer (same statements as rewards-and-timer.sql, without its check query) ----
-- The player's card. Written only by save_look(), which checks level and badges.
alter table public.profiles
  add column if not exists look_icon text not null default 'user',
  add column if not exists look_color text not null default 'paper',
  add column if not exists look_frame text not null default 'none',
  add column if not exists shown_badges text[] not null default '{}';

-- Same thresholds as rewards.ts.
create or replace function private.level_for(total integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when total >= 800 then 6
    when total >= 500 then 5
    when total >= 300 then 4
    when total >= 150 then 3
    when total >= 60 then 2
    else 1
  end;
$$;

-- Same rules as earnedBadges() in rewards.ts. Badges are never taken away: they come from all history.
create or replace function private.badges_for(player uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  with done as (
    select c.completed_on, c.squad_id, c.quest_id from public.quest_completions c where c.user_id = player
  ),
  days as (select distinct completed_on from done),
  runs as (
    select count(*) as length
    from (select completed_on - (row_number() over (order by completed_on))::integer as run from days) d
    group by run
  ),
  stats as (
    select
      (select count(*) from done) as quests,
      (select count(distinct q.interest) from done join public.quests q on q.id = done.quest_id) as kinds,
      (select count(*) from done where squad_id is not null) as team_quests,
      (select coalesce(max(length), 0) from runs) as best_streak,
      (select count(*) from days) as active_days
  )
  select array_remove(array[
    case when quests >= 1 then 'first_quest' end,
    case when quests >= 10 then 'ten_quests' end,
    case when kinds >= 3 then 'three_kinds' end,
    case when team_quests >= 5 then 'team_five' end,
    case when best_streak >= 3 then 'streak_three' end,
    case when active_days >= 7 then 'seven_days' end
  ], null)
  from stats;
$$;
revoke execute on function private.level_for(integer), private.badges_for(uuid) from public, anon, authenticated;

create or replace function public.get_my_progress()
returns table (xp integer, level integer, badges text[], display_name text, look_icon text, look_color text, look_frame text, shown_badges text[])
language sql
stable
security definer
set search_path = ''
as $$
  select p.xp, private.level_for(p.xp), private.badges_for(p.id), p.display_name, p.look_icon, p.look_color, p.look_frame, p.shown_badges
  from public.profiles p
  where p.id = (select auth.uid());
$$;

create or replace function public.save_look(new_name text, new_icon text, new_color text, new_frame text, new_badges text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  my_level integer;
  clean_name text := btrim(new_name);
  badges text[] := coalesce(new_badges, '{}');
  icon_level integer;
  color_level integer;
  frame_level integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if clean_name is null or char_length(clean_name) not between 1 and 20 then raise exception 'invalid_name'; end if;
  select private.level_for(p.xp) into my_level from public.profiles p where p.id = uid;
  -- The level each item needs; same table as rewards.ts. Unknown ids give null.
  icon_level := case new_icon when 'user' then 1 when 'sun' then 1 when 'star' then 2 when 'music' then 3 when 'zap' then 4 when 'award' then 5 end;
  color_level := case new_color when 'paper' then 1 when 'lime' then 1 when 'pink' then 2 when 'ink' then 4 when 'gold' then 6 end;
  frame_level := case new_frame when 'none' then 1 when 'white' then 2 when 'lime' then 3 when 'pink' then 4 when 'gold' then 5 end;
  if icon_level is null or color_level is null or frame_level is null
     or greatest(icon_level, color_level, frame_level) > my_level then
    raise exception 'locked_item';
  end if;
  if cardinality(badges) > 3 or not badges <@ private.badges_for(uid) then raise exception 'locked_item'; end if;
  update public.profiles p
    set display_name = clean_name, look_icon = new_icon, look_color = new_color, look_frame = new_frame, shown_badges = badges
    where p.id = uid;
end;
$$;

-- The cards of my own team. Never returns anyone's trigger, plan or screen time.
create or replace function public.get_squad_members()
returns table (display_name text, level integer, look_icon text, look_color text, look_frame text, shown_badges text[], is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, private.level_for(p.xp), p.look_icon, p.look_color, p.look_frame, p.shown_badges, p.id = (select auth.uid())
  from public.squad_members me
  join public.squad_members m on m.squad_id = me.squad_id
  join public.profiles p on p.id = m.user_id
  where me.user_id = (select auth.uid())
  order by m.joined_at;
$$;

-- Timer ----------------------------------------------------------------------------------------------

-- The return type changes (void -> row), so the old function has to be dropped first.
drop function if exists public.start_quest_session(text);
create function public.start_quest_session(quest_id text)
returns table (ends_at timestamptz, server_now timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  minutes integer;
  finish timestamptz;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select q.duration_minutes into minutes from public.quests q where q.id = start_quest_session.quest_id and q.is_active;
  if minutes is null then raise exception 'quest_not_found'; end if;
  finish := now() + make_interval(mins => minutes);
  insert into public.quest_sessions as s (user_id, quest_id, started_at, ends_at)
    values (uid, start_quest_session.quest_id, now(), finish)
  on conflict (user_id) do update
    set quest_id = excluded.quest_id, started_at = excluded.started_at, ends_at = excluded.ends_at;
  return query select finish, now();
end;
$$;

create or replace function public.complete_quest(quest_id text, on_date date)
returns table (xp_earned integer, total_xp integer, squad_bonus integer, squad_xp integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q public.quests;
  my_squad uuid;
  bonus integer := 0;
  earned integer;
  new_total integer;
  new_squad_xp integer;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  -- The phone's day may differ from the server's by the time zone, never by more.
  if on_date not between current_date - 1 and current_date + 1 then raise exception 'invalid_date'; end if;
  select * into q from public.quests where quests.id = complete_quest.quest_id and is_active;
  if q.id is null then raise exception 'quest_not_found'; end if;
  if (select count(*) from public.quest_completions c where c.user_id = uid and c.completed_on = on_date) >= 20 then
    raise exception 'daily_limit';
  end if;
  -- The time must have passed (30 s slack for clock and network). Deleting here also stops double claims.
  delete from public.quest_sessions s
    where s.user_id = uid and s.quest_id = complete_quest.quest_id and now() >= s.ends_at - interval '30 seconds';
  if not found then
    if exists (select 1 from public.quest_sessions s where s.user_id = uid and s.quest_id = complete_quest.quest_id) then
      raise exception 'too_early';
    end if;
    raise exception 'no_session';
  end if;
  select m.squad_id into my_squad from public.squad_members m where m.user_id = uid;
  if my_squad is not null then bonus := 10; end if;
  earned := q.xp_reward + bonus;
  insert into public.quest_completions (user_id, quest_id, squad_id, title, xp_earned, completed_on)
    values (uid, q.id, my_squad, q.title, earned, on_date);
  update public.profiles p set xp = p.xp + earned where p.id = uid returning p.xp into new_total;
  if my_squad is not null then
    update public.squads s set xp = s.xp + earned where s.id = my_squad returning s.xp into new_squad_xp;
  end if;
  return query select earned, coalesce(new_total, 0), bonus, new_squad_xp;
end;
$$;

revoke execute on function public.get_my_progress(), public.save_look(text, text, text, text, text[]), public.get_squad_members(), public.start_quest_session(text), public.complete_quest(text, date) from public, anon;
grant execute on function public.get_my_progress(), public.save_look(text, text, text, text, text[]), public.get_squad_members(), public.start_quest_session(text), public.complete_quest(text, date) to authenticated;

