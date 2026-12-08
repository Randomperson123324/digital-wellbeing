-- AETHER LINK: "my plan" and "friends doing a quest now".
-- Safe to run more than once. Paste all of it into Supabase > SQL Editor and press Run.
-- Run it after schema.sql (and finish-setup.sql on the existing project).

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

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';

-- Check: this should list 3 functions.
select routine_name from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('start_quest_session', 'stop_quest_session', 'get_squad_now')
order by routine_name;
