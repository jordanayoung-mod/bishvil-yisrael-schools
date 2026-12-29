-- When an admin sends the class-race teaser, this is the moment. Students see the picture once per value of this column.
alter table public.app_settings add column if not exists race_teaser_at timestamptz;
