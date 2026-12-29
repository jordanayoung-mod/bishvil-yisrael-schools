-- Which student photos Jordana chose for the grade book (set from the staff photo picker).
-- photo_id is the submission id, plus ":s<n>" for an extra (side) photo of that submission.
create table if not exists public.book_photo_picks (
  photo_id text primary key,
  submission_id uuid not null references public.submissions(id) on delete cascade,
  station_number int not null check (station_number between 1 and 10),
  pick text not null check (pick in ('use', 'hero', 'no')),
  updated_at timestamptz not null default now()
);
create index if not exists book_photo_picks_station on public.book_photo_picks(station_number);
alter table public.book_photo_picks enable row level security;
