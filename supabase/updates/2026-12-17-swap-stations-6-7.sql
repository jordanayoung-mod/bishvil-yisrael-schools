-- 18.12 schedule: the Kotel yeshiva (09:00) comes before the Old City navigation (10:00).
-- Swap the whole content of station rows 6 and 7. The unlock code travels with its place:
-- the Kotel yeshiva keeps 1967 and the navigation keeps 1949. Nothing has been submitted for either station yet.
update public.stations a set
  title_he = b.title_he, subtitle_he = b.subtitle_he, date_label_he = b.date_label_he, unlock_code = b.unlock_code,
  shvil_name = b.shvil_name, booklet_pages = b.booklet_pages, source_excerpt_he = b.source_excerpt_he,
  prompt_questions = b.prompt_questions, photo_instruction_he = b.photo_instruction_he, etiquette_warning_he = b.etiquette_warning_he,
  pillars = b.pillars, side_quest = b.side_quest, speed_trivia = b.speed_trivia
from (select * from public.stations where station_number in (6, 7)) b
where a.station_number in (6, 7) and b.station_number = case a.station_number when 6 then 7 else 6 end;
update public.stations set date_label_he = '18.12 | 09:00' where station_number = 6;
update public.stations set date_label_he = '18.12 | 10:00' where station_number = 7;
-- Station 5: Nachlaot is not on the schedule, so the subtitle no longer mentions it (Mahane Yehuda stays).
update public.stations set subtitle_he = $q$עם אחד, קהילות רבות · המגזר החרדי ושוק מחנה יהודה$q$ where station_number = 5;
