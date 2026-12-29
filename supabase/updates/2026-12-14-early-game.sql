-- Early-entry game: a short timed question for the students an admin picks. Nothing is created for anyone else.
-- One row per chosen student. Nobody sees the game until an admin presses the start button (released_at). The server hands out the question and checks the answer, so the answer never reaches the phone.
create table if not exists public.early_games (
  student_id uuid primary key references public.students(id) on delete cascade,
  released_at timestamptz, shown_at timestamptz, question_at timestamptz, question_index int,
  resolved_at timestamptz, passed boolean, penalty_xp int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.early_games enable row level security;

-- Closes the game exactly once. A miss (wrong year or out of time) takes 200 points off, never below zero.
-- Returns the points taken off, or -1 when the game was already closed or does not exist.
create or replace function public.resolve_early_game(p_student uuid, p_passed boolean, p_penalty int default 200)
returns int language plpgsql security definer set search_path = public as $$
declare done int; removed int := 0; current_xp int;
begin
  update early_games set resolved_at = now(), passed = p_passed where student_id = p_student and resolved_at is null;
  get diagnostics done = row_count;
  if done = 0 then return -1; end if;
  if not p_passed then
    select xp_points into current_xp from students where id = p_student for update;
    removed := least(coalesce(current_xp, 0), p_penalty);
    update students set xp_points = xp_points - removed where id = p_student;
    update early_games set penalty_xp = removed where student_id = p_student;
  end if;
  return removed;
end $$;
revoke all on function public.resolve_early_game(uuid,boolean,int) from public, anon, authenticated;
grant execute on function public.resolve_early_game(uuid,boolean,int) to service_role;
