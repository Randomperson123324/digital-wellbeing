-- AETHER LINK: the last part of the database setup (join a team, leave a team, finish a quest).
-- Safe to run more than once. Paste all of it into Supabase > SQL Editor and press Run.

create or replace function public.join_squad_by_code(code text, on_date date)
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

create or replace function public.leave_squad()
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

revoke execute on function public.join_squad_by_code(text, date), public.leave_squad(), public.complete_quest(text, date) from public, anon;
grant execute on function public.join_squad_by_code(text, date), public.leave_squad(), public.complete_quest(text, date) to authenticated;

-- Check: this should list 5 functions.
select routine_name from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('get_my_squad', 'create_squad', 'join_squad_by_code', 'leave_squad', 'complete_quest')
order by routine_name;
