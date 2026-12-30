-- =============================================================
-- Team Hub — chat, assignments, classroom, scripts
-- Runs after schema.sql. Safe to run again (it won't wipe data).
-- =============================================================

-- ---------- Helpers ----------

-- True when the signed-in user is an active member (rep or admin).
create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active'
  );
$$;

-- Names for everyone on the team (no phone/email), for chat and progress lists.
create or replace function public.get_members()
returns table (id uuid, full_name text, role text, status text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, p.role, p.status
  from public.profiles p
  where public.is_member()
  order by p.full_name;
$$;

-- ---------- Chat ----------

create table if not exists public.channels (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (name ~ '^[a-z0-9][a-z0-9-]{0,31}$'),
  topic       text not null default '' check (char_length(topic) <= 200),
  admin_only  boolean not null default false,   -- only admins can post (announcements)
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references public.channels(id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index if not exists messages_channel_time on public.messages (channel_id, created_at desc);

create or replace function public.mark_edited()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.edited_at := now();
  return new;
end;
$$;

drop trigger if exists messages_edited on public.messages;
create trigger messages_edited
  before update on public.messages
  for each row execute function public.mark_edited();

-- ---------- Assignments ----------

create table if not exists public.assignments (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(btrim(title)) between 1 and 140),
  details     text not null default '' check (char_length(details) <= 5000),
  link        text not null default '' check (char_length(link) <= 500),
  due_at      timestamptz,
  archived    boolean not null default false,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.assignment_submissions (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  note          text not null default '' check (char_length(note) <= 2000),
  link          text not null default '' check (char_length(link) <= 500),
  completed_at  timestamptz not null default now(),
  primary key (assignment_id, user_id)
);

-- ---------- Classroom ----------

create table if not exists public.modules (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  module_id   uuid not null references public.modules(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 140),
  video_url   text not null default '' check (char_length(video_url) <= 500),
  body        text not null default '' check (char_length(body) <= 20000),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists lessons_module on public.lessons (module_id, position);

create table if not exists public.lesson_progress (
  lesson_id     uuid not null references public.lessons(id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  completed_at  timestamptz not null default now(),
  primary key (lesson_id, user_id)
);

-- ---------- Scripts ----------

create table if not exists public.scripts (
  id          uuid primary key default gen_random_uuid(),
  category    text not null default 'General' check (char_length(btrim(category)) between 1 and 40),
  title       text not null check (char_length(btrim(title)) between 1 and 140),
  body        text not null default '' check (char_length(body) <= 20000),
  position    int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists scripts_touch on public.scripts;
create trigger scripts_touch
  before update on public.scripts
  for each row execute function public.touch_updated_at();

-- ---------- Starter channels ----------

insert into public.channels (name, topic, admin_only, position) values
  ('announcements', 'Updates from leadership. Read these.', true, 0),
  ('general', 'Anything and everything.', false, 1),
  ('wins', 'Sales, big days, PRs. Post them here.', false, 2),
  ('questions', 'Stuck on a rebuttal? Ask here.', false, 3)
on conflict (name) do nothing;

-- ---------- Permissions ----------

alter table public.channels               enable row level security;
alter table public.messages               enable row level security;
alter table public.assignments            enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.modules                enable row level security;
alter table public.lessons                enable row level security;
alter table public.lesson_progress        enable row level security;
alter table public.scripts                enable row level security;

revoke all on public.channels, public.messages, public.assignments, public.assignment_submissions,
              public.modules, public.lessons, public.lesson_progress, public.scripts
  from anon, authenticated;

-- Content everyone reads, only admins write.
grant select, insert, update, delete on public.channels, public.assignments, public.modules,
                                        public.lessons, public.scripts to authenticated;
-- Chat: post, edit own text, delete.
grant select, insert, delete on public.messages to authenticated;
grant update (body) on public.messages to authenticated;
-- Completions: each person manages their own.
grant select, insert, delete on public.assignment_submissions, public.lesson_progress to authenticated;
grant update (note, link, completed_at) on public.assignment_submissions to authenticated;

revoke execute on function public.is_member() from public, anon;
revoke execute on function public.get_members() from public, anon;
revoke execute on function public.mark_edited() from public, anon, authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.get_members() to authenticated;

-- Read: any active member. Write: admins.
do $$
declare t text;
begin
  foreach t in array array['channels', 'assignments', 'modules', 'lessons', 'scripts'] loop
    execute format('drop policy if exists "%1$s: members read" on public.%1$I', t);
    execute format('create policy "%1$s: members read" on public.%1$I for select to authenticated using ((select public.is_member()))', t);
    execute format('drop policy if exists "%1$s: admins write" on public.%1$I', t);
    execute format('create policy "%1$s: admins write" on public.%1$I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

-- Messages
drop policy if exists "messages: members read" on public.messages;
create policy "messages: members read" on public.messages
  for select to authenticated
  using ((select public.is_member()));

drop policy if exists "messages: members post" on public.messages;
create policy "messages: members post" on public.messages
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select public.is_member())
    and (
      (select public.is_admin())
      or not exists (select 1 from public.channels c where c.id = channel_id and c.admin_only)
    )
  );

drop policy if exists "messages: edit own" on public.messages;
create policy "messages: edit own" on public.messages
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()));

drop policy if exists "messages: delete own or admin" on public.messages;
create policy "messages: delete own or admin" on public.messages
  for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Assignment completions + lesson progress: own rows; admins read all.
do $$
declare t text;
begin
  foreach t in array array['assignment_submissions', 'lesson_progress'] loop
    execute format('drop policy if exists "%1$s: read own or admin" on public.%1$I', t);
    execute format('create policy "%1$s: read own or admin" on public.%1$I for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()))', t);
    execute format('drop policy if exists "%1$s: add own" on public.%1$I', t);
    execute format('create policy "%1$s: add own" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_member()))', t);
    execute format('drop policy if exists "%1$s: remove own" on public.%1$I', t);
    execute format('create policy "%1$s: remove own" on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

drop policy if exists "assignment_submissions: edit own" on public.assignment_submissions;
create policy "assignment_submissions: edit own" on public.assignment_submissions
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------- Live chat ----------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- Scripts can be grouped into sections inside a category (e.g. Smoke, Objections).
-- A category with no sections shows as a step-by-step flow.
alter table public.scripts add column if not exists section text check (section is null or char_length(section) <= 60);
