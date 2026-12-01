-- =============================================================
-- Team Portal — database setup
-- Paste this whole file into Supabase → SQL Editor → Run.
-- Safe to run again later (it won't wipe data).
-- =============================================================

-- ---------- Tables ----------

-- One row per person who signs up (rep or admin).
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 100),
  email       text not null default '',
  phone       text not null default '' check (char_length(phone) <= 30),
  role        text not null default 'rep'    check (role in ('rep', 'admin')),
  status      text not null default 'active' check (status in ('active', 'archived')),
  created_at  timestamptz not null default now()
);

-- Weekly availability for training calls.
-- slots = hour-of-week numbers in the rep's own timezone:
--   0 = Monday 12am, 9 = Monday 9am, 24 = Tuesday 12am ... 167 = Sunday 11pm
create table if not exists public.availability (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  timezone    text not null default 'America/New_York' check (char_length(timezone) <= 64),
  slots       smallint[] not null default '{}'
              check (0 <= all(slots) and 167 >= all(slots) and coalesce(array_length(slots, 1), 0) <= 168),
  notes       text not null default '' check (char_length(notes) <= 1000),
  updated_at  timestamptz not null default now()
);

-- ---------- Helpers ----------

-- True when the signed-in user is an admin.
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin' and status = 'active'
  );
$$;

-- When someone signs up, create their profile + empty availability.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 100),
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 30)
  )
  on conflict (id) do nothing;

  insert into public.availability (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep availability.updated_at current.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists availability_touch on public.availability;
create trigger availability_touch
  before update on public.availability
  for each row execute function public.touch_updated_at();

-- Admin-only: change someone's role or archive them.
create or replace function public.admin_update_member(
  target uuid,
  new_role text default null,
  new_status text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can do that';
  end if;
  if target = (select auth.uid()) and (new_role = 'rep' or new_status = 'archived') then
    raise exception 'You can''t demote or archive yourself';
  end if;
  update public.profiles
     set role   = coalesce(new_role, role),
         status = coalesce(new_status, status)
   where id = target;
end;
$$;

-- ---------- Backfill (anyone who signed up before this ran) ----------

insert into public.profiles (id, full_name, email, phone)
select u.id,
       left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 100),
       coalesce(u.email, ''),
       left(coalesce(u.raw_user_meta_data ->> 'phone', ''), 30)
from auth.users u
on conflict (id) do nothing;

insert into public.availability (user_id)
select p.id from public.profiles p
on conflict (user_id) do nothing;

-- ---------- Permissions ----------
-- Reps can read/edit only their own stuff. Admins can read everyone.
-- Nobody can make themselves an admin from the website.

alter table public.profiles     enable row level security;
alter table public.availability enable row level security;

revoke all on public.profiles, public.availability from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

grant select on public.availability to authenticated;
grant insert (user_id, timezone, slots, notes) on public.availability to authenticated;
grant update (timezone, slots, notes) on public.availability to authenticated;

revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.admin_update_member(uuid, text, text) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_update_member(uuid, text, text) to authenticated;

drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "profiles: edit own" on public.profiles;
create policy "profiles: edit own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "availability: read own or admin" on public.availability;
create policy "availability: read own or admin" on public.availability
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "availability: add own" on public.availability;
create policy "availability: add own" on public.availability
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "availability: edit own" on public.availability;
create policy "availability: edit own" on public.availability
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- =============================================================
-- AFTER you sign up on the site yourself, make yourself admin
-- by running this one line (swap in your email):
--
--   update public.profiles set role = 'admin' where email = 'you@example.com';
--
-- =============================================================
