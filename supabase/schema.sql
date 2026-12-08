-- AETHER LINK MVP schema. Apply in the Supabase SQL editor after creating a project.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Friend',
  interests text[] not null default '{}',
  daily_goal_minutes integer not null default 60 check (daily_goal_minutes between 1 and 1440),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  app_name text not null,
  minutes integer not null check (minutes between 0 and 1440),
  logged_at timestamptz not null default now()
);

create table if not exists public.quests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  interest text not null,
  duration_minutes integer not null check (duration_minutes > 0),
  xp_reward integer not null default 20 check (xp_reward >= 0),
  is_active boolean not null default true
);

create table if not exists public.squads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.squad_members (
  squad_id uuid not null references public.squads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (squad_id, user_id)
);

create table if not exists public.quest_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  quest_id uuid references public.quests(id) on delete set null,
  squad_id uuid references public.squads(id) on delete set null,
  title text not null,
  xp_earned integer not null default 0 check (xp_earned >= 0),
  completed_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.usage_logs enable row level security;
alter table public.quests enable row level security;
alter table public.squads enable row level security;
alter table public.squad_members enable row level security;
alter table public.quest_completions enable row level security;

create or replace function public.is_squad_member(check_squad_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.squad_members
    where squad_id = check_squad_id and user_id = auth.uid()
  );
$$;

create or replace function public.add_squad_owner_as_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.squad_members (squad_id, user_id)
  values (new.id, new.owner_id);
  return new;
end;
$$;

drop trigger if exists add_squad_owner_after_create on public.squads;
create trigger add_squad_owner_after_create
  after insert on public.squads
  for each row execute function public.add_squad_owner_as_member();

create policy "Profiles are private to their owner" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Usage logs are private to their owner" on public.usage_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Active quests are readable" on public.quests for select using (is_active);
create policy "Squads are visible to members" on public.squads for select using (
  public.is_squad_member(id)
);
create policy "Owners create squads" on public.squads for insert with check (auth.uid() = owner_id);
create policy "Owners update squads" on public.squads for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Members see squad membership" on public.squad_members for select using (
  public.is_squad_member(squad_id)
);
create policy "Users join as themselves" on public.squad_members for insert with check (auth.uid() = user_id);
create policy "Users leave their own squads" on public.squad_members for delete using (auth.uid() = user_id);
create policy "Completions are visible to their owner" on public.quest_completions for select using (auth.uid() = user_id);
create policy "Users log their own completions" on public.quest_completions for insert with check (auth.uid() = user_id);
