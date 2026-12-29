-- @copyright 2026 Jordana Young
-- @author Jordana Young (https://aiwithjordana.com)
-- @license All rights reserved
-- Run once in a new Supabase project. Includes all ten station seeds below.
begin;
create extension if not exists pgcrypto;

create table public.students (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(full_name) between 2 and 100),
  kita text not null check (kita in ('י׳1','י׳2','י׳3','י׳4')),
  xp_points int not null default 0 check (xp_points >= 0),
  mvp_count int not null default 0, streak_count int not null default 0,
  titles text[] not null default '{}', created_at timestamptz not null default now()
);
create table public.stations (
  station_number int primary key check (station_number between 1 and 10),
  title_he text not null, subtitle_he text not null, date_label_he text not null,
  unlock_code text not null check (unlock_code ~ '^[0-9]{4}$'),
  unlocked_at timestamptz, is_locked boolean not null default true,
  clue_released boolean not null default false,
  shvil_name text not null, booklet_pages text not null, source_excerpt_he text not null,
  prompt_questions jsonb not null, photo_instruction_he text not null,
  etiquette_warning_he text not null, pillars text[] not null,
  side_quest jsonb, speed_trivia jsonb not null
);
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  station_number int not null references public.stations(station_number),
  source_citation_text text not null default '', source_own_words_text text not null default '',
  answers jsonb not null default '{}', takeaway_text text not null default '',
  photo_web_url text, photo_print_url text, photo_caption text not null default '',
  side_quest_completed boolean not null default false, side_quest_media_url text,
  side_media_urls jsonb not null default '[]', trivia_solved boolean not null default false,
  trivia_attempted boolean not null default false, xp_earned int not null default 0,
  is_first_wave boolean not null default false, is_stop_mvp boolean not null default false,
  mvp_category text check (mvp_category is null or length(mvp_category) <= 60),
  golden_bonus int not null default 0, mystery_bonus int not null default 0,
  ai_gatekeeper_passed boolean not null default false,
  ai_headline_he text, ai_praise_he text, ai_missing_prompts jsonb not null default '[]',
  quality_score int check (quality_score between 0 and 100),
  score_breakdown jsonb,
  book_highlight boolean not null default false, best_quote_he text,
  teacher_flagged boolean not null default false, flag_reason_he text,
  status text not null default 'draft' check (status in ('draft','needs_fix','passed')),
  submitted_at timestamptz, updated_at timestamptz not null default now(),
  unique(student_id, station_number)
);
create table public.squad_bonuses (
  id uuid primary key default gen_random_uuid(),
  kita text not null check (kita in ('י׳1','י׳2','י׳3','י׳4')),
  station_number int not null references public.stations(station_number),
  bonus_xp int not null default 100, completed_at timestamptz not null default now(),
  unique(kita, station_number)
);
create table public.final_summaries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.students(id) on delete cascade,
  q1_top_station text not null, q2_two_ideas text not null, q3_society_challenge text not null,
  q4_my_role text not null, q5_before_after text not null, q6_three_pillars_essay text not null,
  ai_rubric_score jsonb, ai_overall_feedback_he text,
  teacher_final_score int check (teacher_final_score between 0 and 100),
  created_at timestamptz not null default now()
);
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  shabbat_mode_active boolean not null default false,
  active_station_number int not null default 1 references public.stations(station_number),
  broadcast_message_he text, golden_until timestamptz, race_teaser_at timestamptz, updated_at timestamptz not null default now()
);
create table public.student_unlocks (
  student_id uuid references public.students(id) on delete cascade,
  station_number int references public.stations(station_number),
  unlocked_at timestamptz not null default now(),
  primary key (student_id, station_number)
);
create table public.rate_limits (
  key text primary key, window_start timestamptz not null, hits int not null
);

create index on public.students(kita);
create index on public.submissions(station_number, ai_gatekeeper_passed);
create index on public.submissions(student_id);
create index on public.submissions(teacher_flagged) where teacher_flagged;

-- Only server-side service_role may mutate grades, identity, scores or PINs.
-- Practice station (kept apart from submissions).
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
alter table public.students enable row level security;
alter table public.stations enable row level security;
alter table public.submissions enable row level security;
alter table public.squad_bonuses enable row level security;
alter table public.final_summaries enable row level security;
alter table public.app_settings enable row level security;
alter table public.student_unlocks enable row level security;
alter table public.rate_limits enable row level security;
create policy own_student on public.students for select to authenticated using (id = auth.uid());
-- No student-facing read policy on submissions or final_summaries: they hold private AI scores and sensitivity flags.
-- The app reads them on the server with the service role and removes those fields before replying.
create policy settings_read on public.app_settings for select to authenticated using (true);

create function public.consume_rate_limit(p_key text, p_limit int, p_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into rate_limits(key, window_start, hits) values(p_key, now(), 1)
  on conflict(key) do update set
    hits = case when rate_limits.window_start < now() - make_interval(secs => p_seconds)
      then 1 else rate_limits.hits + 1 end,
    window_start = case when rate_limits.window_start < now() - make_interval(secs => p_seconds)
      then now() else rate_limits.window_start end
  returning hits into n;
  return n <= p_limit;
end $$;

create function public.lock_station_pass()
returns trigger language plpgsql security definer set search_path = public as $$
declare class_name text;
begin
  select kita into class_name from students where id = new.student_id;
  perform pg_advisory_xact_lock(hashtext(class_name));
  if tg_op = 'UPDATE' and old.ai_gatekeeper_passed then
    if not new.ai_gatekeeper_passed or new.xp_earned <> old.xp_earned
      or new.student_id <> old.student_id or new.station_number <> old.station_number then
      raise exception 'A completed mission is immutable';
    end if;
    return new;
  end if;
  return new;
end $$;
create trigger lock_station_pass before insert or update on public.submissions
for each row execute function public.lock_station_pass();

create function public.handle_station_pass()
returns trigger language plpgsql security definer set search_path = public as $$
declare class_name text; inserted_count int; reward_title text;
begin
  if new.ai_gatekeeper_passed and (tg_op = 'INSERT' or not old.ai_gatekeeper_passed) then
    select kita into class_name from students where id = new.student_id;
    update students set xp_points = xp_points + new.xp_earned,
      streak_count = streak_count + 1
      where id = new.student_id;
    if new.side_quest_completed then
      select side_quest->>'title_reward' into reward_title from stations where station_number = new.station_number;
      if reward_title is not null then
        update students set titles = array_append(titles, reward_title)
        where id = new.student_id and not reward_title = any(titles);
      end if;
    end if;
    if not exists (
      select 1 from students s where s.kita = class_name and s.id <> new.student_id
      and not exists (select 1 from submissions u where u.student_id = s.id
        and u.station_number = new.station_number and u.ai_gatekeeper_passed)
    ) then
      insert into squad_bonuses(kita, station_number) values(class_name, new.station_number)
      on conflict do nothing;
      get diagnostics inserted_count = row_count;
      if inserted_count = 1 then
        update students set xp_points = xp_points + 100 where kita = class_name;
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger station_pass after insert or update on public.submissions
for each row execute function public.handle_station_pass();

create function public.signal_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update app_settings set updated_at = clock_timestamp() where id = 1;
  return new;
end $$;
create trigger scores_changed after insert or update on public.submissions
for each statement execute function public.signal_change();
create trigger roster_changed after insert on public.students
for each statement execute function public.signal_change();

-- Atomic one-attempt trivia reward; cannot replay or race for XP.
create function public.attempt_trivia(p_student uuid, p_station int, p_answer text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare entry submissions; trivia jsonb; correct boolean;
begin
  select * into entry from submissions where student_id = p_student and station_number = p_station for update;
  if not found or not entry.ai_gatekeeper_passed then raise exception 'Mission not passed'; end if;
  if entry.trivia_attempted then raise exception 'Trivia already attempted'; end if;
  select speed_trivia into trivia from stations where station_number = p_station;
  correct := p_answer = trivia->>'answer';
  update submissions set trivia_attempted = true, trivia_solved = correct where id = entry.id;
  if correct then update students set xp_points = xp_points + 75 where id = p_student; end if;
  return jsonb_build_object('correct', correct, 'answer', trivia->>'answer');
end $$;

revoke all on function public.consume_rate_limit(text,int,int) from public, anon, authenticated;
revoke all on function public.attempt_trivia(uuid,int,text) from public, anon, authenticated;
revoke all on function public.handle_station_pass() from public, anon, authenticated;
revoke all on function public.lock_station_pass() from public, anon, authenticated;
revoke all on function public.signal_change() from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text,int,int) to service_role;
grant execute on function public.attempt_trivia(uuid,int,text) to service_role;

-- Teacher-approved MVP: idempotent, keeps students.mvp_count in step with submissions.is_stop_mvp.
-- A teacher may award it to any student's entry for the station, whether or not it was submitted or scored.
-- mvp_count is changed only here, so a recognition given before a submission is never counted twice.
create function public.set_mvp(p_submission uuid, p_award boolean, p_category text default null)
returns void language plpgsql security definer set search_path = public as $$
declare entry submissions;
begin
  select * into entry from submissions where id = p_submission for update;
  if not found then raise exception 'Submission not found'; end if;
  if p_award and not entry.is_stop_mvp then
    update submissions set is_stop_mvp = true, book_highlight = true, mvp_category = p_category where id = p_submission;
    update students set mvp_count = mvp_count + 1 where id = entry.student_id;
  elsif p_award then
    update submissions set mvp_category = p_category where id = p_submission;
  elsif entry.is_stop_mvp then
    update submissions set is_stop_mvp = false, mvp_category = null where id = p_submission;
    update students set mvp_count = greatest(mvp_count - 1, 0) where id = entry.student_id;
  end if;
end $$;
revoke all on function public.set_mvp(uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.set_mvp(uuid,boolean,text) to service_role;

-- MVP for a student who has no entry yet for the station: creates an empty draft entry to hold the recognition.
create function public.award_mvp_to_student(p_student uuid, p_station int, p_category text default null)
returns void language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  insert into submissions(student_id, station_number) values (p_student, p_station)
  on conflict (student_id, station_number) do nothing;
  select id into sid from submissions where student_id = p_student and station_number = p_station;
  perform set_mvp(sid, true, p_category);
end $$;
revoke all on function public.award_mvp_to_student(uuid,int,text) from public, anon, authenticated;
grant execute on function public.award_mvp_to_student(uuid,int,text) to service_role;

-- Morning plan per trip day. A null list means "use the built-in plan"; admins can override either list.
create table public.daily_plans (
  day text primary key check (day ~ '^2026-12-[0-9]{2}$'),
  admin_items jsonb, teacher_items jsonb, updated_at timestamptz not null default now()
);
alter table public.daily_plans enable row level security;
-- Staff phones that asked for the morning reminder. role is 'admin' or 'k1'..'k4' (the class).
create table public.staff_push_subscriptions (
  endpoint text primary key,
  role text not null check (role in ('admin','k1','k2','k3','k4')),
  p256dh text not null, auth text not null, created_at timestamptz not null default now()
);
alter table public.staff_push_subscriptions enable row level security;

-- First class to open a locked station with its code wins a bonus for every student enrolled in that class.
create table public.code_cracks (
  station_number int primary key references public.stations(station_number),
  kita text not null check (kita in ('י׳1','י׳2','י׳3','י׳4')),
  student_id uuid references public.students(id) on delete set null,
  bonus_xp int not null, cracked_at timestamptz not null default now()
);
alter table public.code_cracks enable row level security;
-- Returns true only for the single call that wins. Only counts while the station is still locked for everyone.
create function public.award_code_crack(p_student uuid, p_station int, p_bonus int default 50)
returns boolean language plpgsql security definer set search_path = public as $$
declare class_name text; locked boolean; won int;
begin
  select is_locked into locked from stations where station_number = p_station;
  if locked is distinct from true then return false; end if;
  select kita into class_name from students where id = p_student;
  if class_name is null then return false; end if;
  insert into code_cracks(station_number, kita, student_id, bonus_xp) values (p_station, class_name, p_student, p_bonus)
  on conflict (station_number) do nothing;
  get diagnostics won = row_count;
  if won = 0 then return false; end if;
  update students set xp_points = xp_points + p_bonus where kita = class_name;
  return true;
end $$;
revoke all on function public.award_code_crack(uuid,int,int) from public, anon, authenticated;
grant execute on function public.award_code_crack(uuid,int,int) to service_role;

-- A message from a class teacher to their own class only (the grade-wide message lives in app_settings).
create table public.class_messages (
  kita text primary key check (kita in ('י׳1','י׳2','י׳3','י׳4')),
  message text not null default '' check (length(message) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.class_messages enable row level security;

-- Phone push notifications: one row per subscribed browser. Only the server (service role) reads or writes it.
create table public.push_subscriptions (
  endpoint text primary key,
  student_id uuid not null references public.students(id) on delete cascade,
  p256dh text not null, auth text not null, created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;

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

alter publication supabase_realtime add table public.app_settings;
commit;

-- BEGIN GENERATED SEED
-- Generated by npm run seed:sql. Contains staff-only PINs and trivia answers.
begin;
insert into public.stations (
station_number,title_he,subtitle_he,date_label_he,unlock_code,unlocked_at,is_locked,
shvil_name,booklet_pages,source_excerpt_he,prompt_questions,photo_instruction_he,
etiquette_warning_he,pillars,side_quest,speed_trivia) values
(1,'מאיפה אני יוצא למסע?','פאנל הפתיחה','13.12 | 09:00','1948','2026-12-13T09:00:00+02:00',false,'השביל הראשון · שרשרת הדורות','7, 9','תקציר לעיון: נאום הנשיא חיים ויצמן עוסק ברצף הדורות ובבחירה של הדור הנוכחי. קרא את הנוסח המלא בחוברת לפני בחירת ציטוט.','[{"id":"q1","label":"איזו אמירה נשארה איתך? הסבר במילים שלך."},{"id":"q2","label":"איזה ערך מגדיר עבורך זהות יהודית או ישראלית?"},{"id":"q3","label":"איך הדברים מתחברים למי שתהיה בעוד חמש שנים?"},{"id":"q4","label":"מה היית רוצה לחזק בזהות שלך?"},{"id":"q5","label":"חבר בין שניים מהיסודות: עם ישראל, ארץ ישראל ותורת ישראל."}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','מצלמים רק בהסכמה, בלי פרטים אישיים ובלי לפגוע בכבוד המקום.',array['עם ישראל','תורת ישראל'],null,'{"question":"מי נשא את הנאום בעמ׳ 7?","answer":"חיים ויצמן","options":["חיים ויצמן","דוד בן־גוריון","הרב קוק"]}'),
(2,'עיר, חברה וזהות','סיור לימודי בתל אביב','14.12 | 08:00','1909',null,true,'השביל הראשון · לאומיות ואוניברסליות','10–11, 20','תקציר לעיון: זהות לאומית ופתיחות לאנושות אינן בהכרח הפכים. חפש בחוברת את המושגים ובחן אותם מול העיר.','[{"id":"q1","label":"בחר מקום, מבנה, שלט או מפגש מהסיור."},{"id":"q2","label":"תאר את הבחירה שלך. מה לומדים ממנה?"},{"id":"q3","label":"איפה פגשת ייחודיות לאומית לצד פתיחות לאנושות?"},{"id":"q4","label":"איזו שאלה התעוררה אצלך בסיור?"}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','מצלמים רק בהסכמה, בלי פרטים אישיים ובלי לפגוע בכבוד המקום.',array['עם ישראל','ארץ ישראל'],'{"title":"צייד סמלים אורבני","instruction":"מצא סמל שמחבר זהות מקומית ולאומית. צלם והסבר את הבחירה בתובנת התחנה.","xp":100,"media":"photo"}','{"question":"איזה צמד מושגים מופיע בעמ׳ 11?","answer":"לאומיות ואוניברסליות","options":["לאומיות ואוניברסליות","צבא ותורה","מחאה ותיקון"]}'),
(3,'מחברים ידיים לאדמה','יום התנדבות · השומר החדש','17.12 | 08:00','1882',null,true,'השביל השני · בשביל ארץ ישראל','24, 27–28, 30','תקציר לעיון: יחזקאל ל״ו, ח׳ מחבר בין פריחת הארץ לשיבת העם. עיין בפסוק ובדיון שבחוברת.','[{"id":"q1","label":"מה עשית בהתנדבות ומה היה האתגר?"},{"id":"q2","label":"איך פריחת החקלאות מתקשרת לגאולה על פי המקור?"},{"id":"q3","label":"איך עבודה פיזית משפיעה על תחושת השייכות שלך לארץ?"},{"id":"q4","label":"הצע פעולה שבני נוער יכולים להוביל."}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','צילום מכבד ובהסכמת המצולמים.',array['ארץ ישראל','עם ישראל'],'{"title":"לפני ואחרי בשטח","instruction":"צרף שתי תמונות של אותו מקום: לפני העבודה ואחריה.","xp":100,"media":"pair"}','{"question":"איזה נביא מצוטט בעמ׳ 30?","answer":"יחזקאל","options":["יחזקאל","ישעיהו","ירמיהו"]}'),
(4,'להכיר מעבר לכותרת','המגזר החרדי · אנ״א רבין','17.12 | אחה״צ','1947',null,true,'השביל השלישי והשביעי','35, 43, 77','קטע שנמסר בתדריך: הרב אלי סדן — ״להעמיד בשלמות את מודל החיים שאנו מאמינים בו״. עיין בהקשר המלא בעמ׳ 77.','[{"id":"q1","label":"ציין שני דברים חדשים והבחן בין עובדה לדעה."},{"id":"q2","label":"איזו הנחה מוקדמת השתנתה אצלך?"},{"id":"q3","label":"ציין נקודת דמיון ונקודת מחלוקת."},{"id":"q4","label":"איך חיים יחד בלי לוותר על זהות?"},{"id":"q5","label":"נסח שאלה מכבדת שהיית שואל אדם חרדי."}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','אין לצלם משתתפים ללא רשות.',array['עם ישראל','תורת ישראל'],null,'{"question":"מי כתב את המאמר בעמ׳ 77?","answer":"הרב אלי סדן","options":["הרב אלי סדן","הרב שרלו","הרב יואל בן נון"]}'),
(5,'פסיפס של עם','נחלאות ושוק מחנה יהודה','17.12 | ערב','1887',null,true,'השביל השלישי והראשון','18–22, 32, 37','לעיון: הרב יואל בן נון — ״יהודי ישראלי בזהותי״; ערבות הדדית; קמצא ובר קמצא. קרא את המקורות בחוברת.','[{"id":"q1","label":"תאר מפגש בין קהילות או עדות."},{"id":"q2","label":"מה המפגש מלמד על העושר והמורכבות של החברה?"},{"id":"q3","label":"מה היה רגע המפנה בסיפור קמצא ובר קמצא ומה היית משנה?"},{"id":"q4","label":"בחר והסבר: ״כל ישראל ערבים זה בזה״ או ״על קמצא ובר קמצא חרבה ירושלים״."},{"id":"q5","label":"הצע פעולה קטנה לחיזוק ערבות הדדית."},{"id":"q6_deep","label":"העמקה: בחר קהילת עולים, הסבר את טענת הרב יואל בן נון בעמ׳ 18–22 והצע דרך להפוך קיבוץ גלויות לחיבור חי."}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','מצלמים רק בהסכמה, בלי פרטים אישיים ובלי לפגוע בכבוד המקום.',array['עם ישראל','תורת ישראל'],'{"title":"סיפור של בסטה","instruction":"ברשות בעל הדוכן בלבד, הקלט סיפור קצר של כ־15 שניות. אל תקליט פרטים אישיים.","xp":120,"title_reward":"בונה גשרים","media":"audio"}','{"question":"איזה ביטוי מזוהה עם הרב יואל בן נון בעמ׳ 22?","answer":"יהודי ישראלי בזהותי","options":["יהודי ישראלי בזהותי","קמעא קמעא","ממחאה לתיקון"]}'),
(6,'למצוא את הדרך','יום ניווטים בירושלים','18.12 | בוקר','1949',null,true,'השביל החמישי · בשביל הגאולה','59, 61, 64','קטע שנמסר בתדריך: ״קמעא קמעא — לאט לאט״. עיין במקור ובמשמעות ההתקדמות ההדרגתית.','[{"id":"q1","label":"תאר רגע של בחירה, התמדה או שינוי כיוון."},{"id":"q2","label":"מה עזר כשהדרך לא הייתה ברורה?"},{"id":"q3","label":"איך ניווט מתחבר ל״קמעא קמעא״?"},{"id":"q4","label":"פרק יעד אישי או חברתי לשלושה צעדים."},{"id":"q5","label":"מה למדת על עצמך?"}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','מצלמים רק בהסכמה, בלי פרטים אישיים ובלי לפגוע בכבוד המקום.',array['ארץ ישראל','עם ישראל'],'{"title":"סטריק נקודות ציון","instruction":"תעד נקודות ציון מהניווט בתמונה ופרט את רצף ההתקדמות בתובנה שלך.","xp":100,"title_reward":"נווט על","media":"photo"}','{"question":"מה פירוש ״קמעא קמעא״?","answer":"לאט לאט ובהדרגה","options":["לאט לאט ובהדרגה","בבת אחת","ללא שינוי"]}'),
(7,'תורה, מקום וחיים','משימה בישיבת הכותל','18.12 | צהריים','1967',null,true,'השביל הרביעי · בשביל תורת ישראל','47–48, 50, 52, 54, 57','תקציר לעיון: לימוד תורה כחלק מהחיים. בעמ׳ 54 נידון המפגש בין צבא לתורה.','[{"id":"q1","label":"תאר את המשימה ואת הרעיון המרכזי."},{"id":"q2","label":"מה המשמעות של לימוד תורה מול הכותל עבורך?"},{"id":"q3","label":"איזו שאלה מהשביל הרביעי מעסיקה אותך?"},{"id":"q4","label":"איך הופכים ערך למעשה יומיומי?"},{"id":"q5","label":"הראה מפגש של לפחות שניים מהיסודות: עם, ארץ ותורה."}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','אין לצלם מתפללים ללא רשות. התחנה ננעלת לפני שבת.',array['תורת ישראל','ארץ ישראל'],null,'{"question":"איזו דילמה מופיעה בעמ׳ 54?","answer":"צבא ותורה – האם יכולים ללכת ביחד","options":["צבא ותורה – האם יכולים ללכת ביחד","עיר וכפר","לאומיות ואוניברסליות"]}'),
(8,'אחדות היא לא אחידות','שבת סמינריון · ירון אברהם ושו״ת','מוצ״ש 19.12','2023',null,true,'השביל השמיני · מלחמת חרבות ברזל','95, 97, 99, 103, 105','לעיון בחוברת: אחדות, מחלוקת ודברי הרב קוק. שלב רעיון משיחת ירון אברהם על מסע הגיור מעזה ורעיון מהשו״ת.','[{"id":"q1","label":"כתוב רעיון משיחת ירון אברהם ורעיון מהשו״ת עם הרב גיא והמחנכים."},{"id":"q2","label":"מה ההבדל בין אחדות להסכמה?"},{"id":"q3","label":"בחר ציטוט של הרב קוק מהחוברת וחבר למציאות הישראלית."},{"id":"q4","label":"הצע דרך מעשית להפחתת שנאה."},{"id":"q5","label":"איזו שאלה נשארה להמשך בירור?"}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','אין לצלם בשבת או בזמן תפילה. מתעדים וכותבים רק לאחר צאת השבת.',array['עם ישראל','תורת ישראל'],null,'{"question":"מהו סיפורו של ירון אברהם?","answer":"מסע גיור מעזה","options":["מסע גיור מעזה","ניווט בירושלים","הקמת הכנסת"]}'),
(9,'מזיכרון לאחריות','צום עשרה בטבת · זיכרון השואה','20.12 | 08:00','1945',null,true,'השביל הראשון והשלישי','16, 18–22, 32','לעיון: זיכרון, מדינת ישראל וערבות הדדית. קרא את המקורות בעמ׳ 16, 18–22 ו־32 לפני הכתיבה.','[{"id":"q1","label":"מה נחרט בך מהשיחה? כתוב ברגישות ובכבוד."},{"id":"q2","label":"איך זיכרון השואה משפיע על משמעות מדינת ישראל?"},{"id":"q3","label":"איך הדבר מתחבר ל״כל ישראל ערבים זה בזה״?"},{"id":"q4","label":"מהי אחריות הדור הצעיר מעבר לטקסים?"},{"id":"q5","label":"השלם: ״כדי שהזיכרון יהפוך לאחריות, אני יכול...״"}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','אין לצלם תמונות קשות או לפגוע בכבוד המעמד. אפשר לצלם פרט סמלי ומכבד.',array['עם ישראל','ארץ ישראל'],null,'{"question":"איזה צום חל בי׳ בטבת?","answer":"עשרה בטבת / יום הקדיש הכללי","options":["עשרה בטבת / יום הקדיש הכללי","תשעה באב","צום גדליה"]}'),
(10,'להיות חלק מהסיפור','הכנסת ומוזיאון הכנסת','23.12 | יום ד׳','1966',null,true,'השביל השישי · בשביל המדינה','76–77, 82','לעיון: הרב אלי סדן בעמ׳ 76–77 והרב שרלו בעמ׳ 82. מעבר ממחאה לתיקון, בין הסתגרות לטשטוש זהות.','[{"id":"q1","label":"בחר נושא, מקום או פרט בכנסת שממחיש את אחריות נבחרי הציבור."},{"id":"q2","label":"מה ההבדל בין ביקורת לפעולת תיקון?"},{"id":"q3","label":"תאר בעיה בחברה הישראלית, מי פועל מולה ומה התפקיד שלך."},{"id":"q4","label":"הסבר את דברי הרב שרלו על מעבר ממחאה לתיקון."},{"id":"q5","label":"העמקה בעמ׳ 77: הסבר את סכנת ההסתגרות מול טשטוש הזהות. השלם: ״החלק שלי בבניית החברה הישראלית הוא...״"}]','תפוס פרט שמספר את הסיפור של התחנה. הוסף כיתוב שמסביר מה רואים ואיך זה קשור למקור.','מצלמים רק בהסכמה, בלי פרטים אישיים ובלי לפגוע בכבוד המקום.',array['עם ישראל','ארץ ישראל','תורת ישראל'],null,'{"question":"על איזה מעבר מדבר הרב שרלו בעמ׳ 82?","answer":"ממחאה לתיקון","options":["ממחאה לתיקון","מכפר לעיר","מיחיד לרבים"]}')
on conflict (station_number) do nothing;
insert into public.app_settings(id) values(1) on conflict do nothing;
commit;

-- A second phone (or second sign-up) pointing at the student's real profile.
create table public.device_aliases (
  device_id uuid primary key references auth.users(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.device_aliases enable row level security;
create index device_aliases_student_idx on public.device_aliases(student_id);

-- Generated booklet text per student (cache for the teacher "booklet" button).
create table if not exists public.student_booklets (
  student_id uuid primary key references public.students(id) on delete cascade,
  inputs_hash text not null,
  narrative jsonb not null,
  manifest jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.student_booklets enable row level security;

-- Which student photos were chosen for the grade book (staff photo picker). Service role only.
create table if not exists public.book_photo_picks (
  photo_id text primary key,
  submission_id uuid not null references public.submissions(id) on delete cascade,
  station_number int not null check (station_number between 1 and 10),
  pick text not null check (pick in ('use', 'hero', 'no')),
  updated_at timestamptz not null default now()
);
create index if not exists book_photo_picks_station on public.book_photo_picks(station_number);
alter table public.book_photo_picks enable row level security;
