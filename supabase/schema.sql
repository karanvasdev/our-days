-- Our Days — schema, RLS, and helper functions
-- Run this in the Supabase SQL editor (before seed_questions.sql).

-- ============ TABLES ============

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text,
  created_at timestamptz not null default now()
);

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  user_1 uuid not null references public.profiles (id),
  user_2 uuid references public.profiles (id),
  invite_code text not null unique default encode(gen_random_bytes(4), 'hex'),
  unlock_time time not null default '21:00',
  timezone text not null default 'America/Los_Angeles',
  created_at timestamptz not null default now(),
  check (user_1 <> user_2)
);

create table public.daily_questions (
  id serial primary key,
  text text not null,
  depth_tier int not null check (depth_tier between 1 and 5),
  category text not null
);

create table public.capsules (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  date date not null,
  photo_path text,
  gratitude text,
  question_id int references public.daily_questions (id),
  question_answer text,
  mood int check (mood between 1 and 5),
  energy int check (energy between 1 and 5),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, user_id, date)
);

-- Per-viewer open tracking: powers edit-lock, "Waiting" status. Cannot be backfilled.
create table public.capsule_opens (
  capsule_id uuid not null references public.capsules (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id),
  opened_at timestamptz not null default now(),
  primary key (capsule_id, viewer_id)
);

create index capsules_couple_date_idx on public.capsules (couple_id, date);

-- ============ HELPER FUNCTIONS ============

-- The couple the current user belongs to (couples has RLS; definer avoids recursion).
create or replace function public.my_couple_id()
returns uuid
language sql stable security definer set search_path = public as $$
  select id from couples
  where user_1 = auth.uid() or user_2 = auth.uid()
  limit 1;
$$;

create or replace function public.is_couple_member(cid uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from couples
    where id = cid and (user_1 = auth.uid() or user_2 = auth.uid())
  );
$$;

-- Today's date in the couple's shared timezone.
create or replace function public.couple_today(cid uuid)
returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone c.timezone)::date from couples c where c.id = cid;
$$;

-- A capsule dated d is unlocked when d is past, or d is today and unlock_time has passed.
create or replace function public.capsule_unlocked(cid uuid, d date)
returns boolean
language sql stable security definer set search_path = public as $$
  select
    d < (now() at time zone c.timezone)::date
    or (
      d = (now() at time zone c.timezone)::date
      and (now() at time zone c.timezone)::time >= c.unlock_time
    )
  from couples c where c.id = cid;
$$;

-- Join a couple by invite code (definer: the joiner can't see the couple row yet).
create or replace function public.join_couple(code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if (select my_couple_id()) is not null then
    raise exception 'You are already in a couple';
  end if;
  update couples
  set user_2 = auth.uid()
  where invite_code = lower(code) and user_2 is null and user_1 <> auth.uid()
  returning id into cid;
  if cid is null then
    raise exception 'Invalid or already-used invite code';
  end if;
  return cid;
end;
$$;

-- Deterministic shared daily question. Depth tier deepens every 60 days, capped at 5.
-- Both partners always get the same question for the same date.
create or replace function public.get_daily_question(cid uuid, d date)
returns setof public.daily_questions
language plpgsql stable security definer set search_path = public as $$
declare
  tier int;
begin
  if not is_couple_member(cid) then
    return;
  end if;
  select least(5, 1 + floor((d - c.created_at::date) / 60.0)::int)
  into tier from couples c where c.id = cid;

  -- Deterministic per (couple, date): both partners always see the same question.
  -- Mostly current-tier, with earlier tiers mixed in for variety.
  return query
    select * from daily_questions q
    where q.depth_tier <= tier
    order by (q.depth_tier = tier) desc,
             abs(hashtext(cid::text || d::text || q.id::text))
    limit 1;
end;
$$;

-- Has the partner sealed a capsule for this date? (Boolean only — never leaks
-- content before unlock; used for the "waiting for them" status.)
create or replace function public.partner_submitted(d date)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from capsules
    where couple_id = my_couple_id() and date = d and user_id <> auth.uid()
  );
$$;

-- Keep updated_at fresh on edits.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger capsules_touch before update on public.capsules
for each row execute function public.touch_updated_at();

-- Auto-create a profile on signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ============ ROW LEVEL SECURITY ============

alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.daily_questions enable row level security;
alter table public.capsules enable row level security;
alter table public.capsule_opens enable row level security;

-- profiles: read self + partner; write self.
create policy "profiles read self or partner" on public.profiles
for select using (
  id = auth.uid()
  or exists (
    select 1 from public.couples c
    where (c.user_1 = auth.uid() and c.user_2 = profiles.id)
       or (c.user_2 = auth.uid() and c.user_1 = profiles.id)
  )
);
create policy "profiles insert self" on public.profiles
for insert with check (id = auth.uid());
create policy "profiles update self" on public.profiles
for update using (id = auth.uid());

-- couples: members read/update; anyone (authed) can create one as user_1.
create policy "couples read member" on public.couples
for select using (user_1 = auth.uid() or user_2 = auth.uid());
create policy "couples insert as user_1" on public.couples
for insert with check (user_1 = auth.uid() and user_2 is null);
create policy "couples update member" on public.couples
for update using (user_1 = auth.uid() or user_2 = auth.uid());

-- daily_questions: readable by all signed-in users (assignment goes through the RPC).
create policy "questions readable" on public.daily_questions
for select using (auth.role() = 'authenticated');

-- capsules:
--   own capsules: always readable.
--   partner's: only once unlocked (past date, or today after unlock time).
create policy "capsules select" on public.capsules
for select using (
  user_id = auth.uid()
  or (is_couple_member(couple_id) and capsule_unlocked(couple_id, date))
);
create policy "capsules insert own" on public.capsules
for insert with check (user_id = auth.uid() and is_couple_member(couple_id));
-- Editable after sealing, locked once the partner has opened it.
create policy "capsules update own until opened" on public.capsules
for update using (
  user_id = auth.uid()
  and not exists (
    select 1 from public.capsule_opens o
    where o.capsule_id = capsules.id and o.viewer_id <> auth.uid()
  )
);

-- capsule_opens: members record & read opens for their couple's capsules.
create policy "opens select member" on public.capsule_opens
for select using (
  exists (
    select 1 from public.capsules cap
    where cap.id = capsule_opens.capsule_id and is_couple_member(cap.couple_id)
  )
);
create policy "opens insert self" on public.capsule_opens
for insert with check (
  viewer_id = auth.uid()
  and exists (
    select 1 from public.capsules cap
    where cap.id = capsule_opens.capsule_id and is_couple_member(cap.couple_id)
  )
);

-- ============ STORAGE ============

insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

-- Photo paths are "{couple_id}/{user_id}-{date}.webp" — members only.
create policy "photos insert member" on storage.objects
for insert with check (
  bucket_id = 'photos'
  and is_couple_member((split_part(name, '/', 1))::uuid)
);
create policy "photos read member" on storage.objects
for select using (
  bucket_id = 'photos'
  and is_couple_member((split_part(name, '/', 1))::uuid)
);
create policy "photos update member" on storage.objects
for update using (
  bucket_id = 'photos'
  and is_couple_member((split_part(name, '/', 1))::uuid)
);
create policy "photos delete member" on storage.objects
for delete using (
  bucket_id = 'photos'
  and is_couple_member((split_part(name, '/', 1))::uuid)
);
