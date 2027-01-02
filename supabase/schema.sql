-- GoalTrack Supabase Database Schema (Free Tier Ready for 1,000 - 2,000+ Students)
-- Paste this entire script into Supabase Dashboard -> SQL Editor -> Run

-- 1. Student Profiles Table (1 row per registered student)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  student_id text not null,
  full_name text not null,
  major text not null default '',
  class_name text not null default '',
  cohort text not null default '',
  faculty text not null default '',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enforce unique Student ID (MSSV) case-insensitively
create unique index if not exists profiles_student_id_upper_idx
  on public.profiles (upper(trim(student_id)))
  where trim(student_id) <> '';

-- 2. Portal Data Table (JSON state per student; actual files stay on each student's Google Drive)
create table if not exists public.portal_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 3. Friend Requests Table
create table if not exists public.friend_requests (
  id text primary key,
  from_user_id uuid not null references auth.users (id) on delete cascade,
  from_student_id text not null default '',
  from_name text not null default '',
  from_major text not null default '',
  to_user_id uuid not null references auth.users (id) on delete cascade,
  to_student_id text not null default '',
  to_name text not null default '',
  to_major text not null default '',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists friend_requests_participants_idx
  on public.friend_requests (from_user_id, to_user_id);

-- 4. Shared Items Table (Shares links/Drive references/quizzes between friends)
create table if not exists public.shared_items (
  share_id text primary key,
  kind text not null check (kind in ('material', 'quiz', 'course')),
  title text not null,
  subtitle text not null default '',
  message text,
  from_user_id uuid not null references auth.users (id) on delete cascade,
  from_student_id text not null default '',
  from_name text not null default '',
  to_user_id uuid not null references auth.users (id) on delete cascade,
  to_student_id text not null default '',
  to_name text not null default '',
  course_code_hint text,
  course_name_hint text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'unread' check (status in ('unread', 'imported')),
  created_at timestamptz not null default now()
);

create index if not exists shared_items_to_user_idx
  on public.shared_items (to_user_id, created_at desc);

-- 5. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.portal_data enable row level security;
alter table public.friend_requests enable row level security;
alter table public.shared_items enable row level security;

-- Profiles policies: authenticated students can discover peers by MSSV/name and manage only their own row
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Portal data policies: strictly private to the owner
drop policy if exists "portal_data_select_own" on public.portal_data;
create policy "portal_data_select_own"
  on public.portal_data for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "portal_data_insert_own" on public.portal_data;
create policy "portal_data_insert_own"
  on public.portal_data for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "portal_data_update_own" on public.portal_data;
create policy "portal_data_update_own"
  on public.portal_data for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Friend requests policies: only sender and recipient can read/modify
drop policy if exists "friend_requests_select_participant" on public.friend_requests;
create policy "friend_requests_select_participant"
  on public.friend_requests for select
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

drop policy if exists "friend_requests_insert_sender" on public.friend_requests;
create policy "friend_requests_insert_sender"
  on public.friend_requests for insert
  to authenticated
  with check (auth.uid() = from_user_id);

drop policy if exists "friend_requests_update_participant" on public.friend_requests;
create policy "friend_requests_update_participant"
  on public.friend_requests for update
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

drop policy if exists "friend_requests_delete_participant" on public.friend_requests;
create policy "friend_requests_delete_participant"
  on public.friend_requests for delete
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

-- Shared items policies: only sender and recipient can access
drop policy if exists "shared_items_select_participant" on public.shared_items;
create policy "shared_items_select_participant"
  on public.shared_items for select
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

drop policy if exists "shared_items_insert_sender" on public.shared_items;
create policy "shared_items_insert_sender"
  on public.shared_items for insert
  to authenticated
  with check (auth.uid() = from_user_id);

drop policy if exists "shared_items_update_recipient" on public.shared_items;
create policy "shared_items_update_recipient"
  on public.shared_items for update
  to authenticated
  using (auth.uid() = to_user_id);

drop policy if exists "shared_items_delete_participant" on public.shared_items;
create policy "shared_items_delete_participant"
  on public.shared_items for delete
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

-- 6. Grant Schema & Table Privileges for Supabase Authenticated Role
grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.portal_data to authenticated;
grant select, insert, update, delete on table public.friend_requests to authenticated;
grant select, insert, update, delete on table public.shared_items to authenticated;

