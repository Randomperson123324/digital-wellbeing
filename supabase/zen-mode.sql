-- AETHER LINK: screen breaks (พักจอ) that teammates can see.
-- Safe to run more than once. Paste all of it into Supabase > SQL Editor and press Run.
-- Run it after rewards-and-timer.sql. It changes nothing that exists: quests, XP and the quest timer are untouched.
-- A break gives no XP. Teammates only see a name and the time the break ends.

-- One break per player. No direct access: only the functions below read or write it.
create table if not exists public.zen_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null
);
alter table public.zen_sessions enable row level security;
revoke all on public.zen_sessions from anon, authenticated;

-- The server sets the end time. Only the lengths the app offers are accepted.
create or replace function public.start_zen(minutes integer)
returns table (ends_at timestamptz, server_now timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  finish timestamptz;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if start_zen.minutes is null or start_zen.minutes not in (15, 30, 60) then raise exception 'invalid_minutes'; end if;
  finish := now() + make_interval(mins => start_zen.minutes);
  insert into public.zen_sessions as z (user_id, started_at, ends_at)
    values (uid, now(), finish)
  on conflict (user_id) do update
    set started_at = excluded.started_at, ends_at = excluded.ends_at;
  return query select finish, now();
end;
$$;

create or replace function public.stop_zen()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  delete from public.zen_sessions z where z.user_id = (select auth.uid());
end;
$$;

-- The other members of my team who are on a break right now. Never returns anything else about them.
create or replace function public.get_squad_zen()
returns table (display_name text, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, z.ends_at
  from public.squad_members me
  join public.squad_members other on other.squad_id = me.squad_id and other.user_id <> me.user_id
  join public.zen_sessions z on z.user_id = other.user_id and z.ends_at > now()
  join public.profiles p on p.id = other.user_id
  where me.user_id = (select auth.uid())
  order by z.ends_at;
$$;

revoke execute on function public.start_zen(integer), public.stop_zen(), public.get_squad_zen() from public, anon;
grant execute on function public.start_zen(integer), public.stop_zen(), public.get_squad_zen() to authenticated;

-- Make the API see the new functions at once.
notify pgrst, 'reload schema';

-- Check: this should list 3 functions.
select routine_name from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('start_zen', 'stop_zen', 'get_squad_zen')
order by routine_name;
