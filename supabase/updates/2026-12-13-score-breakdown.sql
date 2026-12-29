-- Per-category rubric levels and evidence behind each station's internal quality score (staff only).
alter table public.submissions add column if not exists score_breakdown jsonb;
