-- AETHER LINK: levels, badges, profile looks, and a quest timer the server checks.
-- Safe to run more than once. Paste all of it into Supabase > SQL Editor and press Run.
-- Run it after plan-and-friends.sql.
-- After this runs, a quest only gives XP if it was started and its time has passed.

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

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';

-- Check: this should list 4 functions.
select routine_name from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('get_my_progress', 'save_look', 'get_squad_members', 'start_quest_session')
order by routine_name;
