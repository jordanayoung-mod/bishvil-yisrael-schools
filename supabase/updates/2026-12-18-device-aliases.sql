-- Lets a second phone (or a second sign-up on the same phone) point at the student's real profile.
create table if not exists public.device_aliases (
  device_id uuid primary key references auth.users(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.device_aliases enable row level security;
create index if not exists device_aliases_student_idx on public.device_aliases(student_id);
