-- Practice station: stored apart from the real stations so it never affects points, unlocks, the journal or the book.
create table if not exists public.practice_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  source_citation_text text not null default '', source_own_words_text text not null default '',
  answers jsonb not null default '{}', takeaway_text text not null default '',
  photo_web_url text, photo_print_url text, photo_caption text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(student_id)
);
alter table public.practice_submissions enable row level security;
