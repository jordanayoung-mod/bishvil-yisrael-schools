-- Remembers each student's generated booklet text so a reprint is identical and free.
create table if not exists public.student_booklets (
  student_id uuid primary key references public.students(id) on delete cascade,
  inputs_hash text not null,
  narrative jsonb not null,
  manifest jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.student_booklets enable row level security;
