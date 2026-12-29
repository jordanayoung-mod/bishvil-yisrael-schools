# Data inventory

Student identities are minors. The schools copy must hold synthetic data only.

## Personal data held (schema: `supabase/schema.sql`)
| Data | Table / store | Notes |
|---|---|---|
| Full name (2–100 chars), class (י׳1–י׳4) | `students` | Typed by the student; **not verified** against any school roster |
| Anonymous device identity | Supabase `auth.users` (anonymous sign-in) = `students.id` | One identity per phone; `device_aliases` links a second phone to the same student |
| Answers, takeaways, captions, quotes | `submissions` (jsonb/text), `final_summaries` | Free text written by minors; may contain names, opinions, family and religious information |
| Photos (web + print versions) | Cloudflare R2, key `<student-id>/<station>/<kind>-<uuid>.<ext>`; URL stored in `submissions` | Photos of the trip; may show faces of students/third parties |
| Side-quest audio recordings | R2 (`side-audio*`) | Voices of minors |
| Voice dictated into text boxes | Sent to Gemini for transcription; policy says the recording is not saved | See external services |
| Scores and AI verdicts | `submissions.quality_score`, `score_breakdown`, `ai_*`, `teacher_flagged`, `flag_reason_he` | Evaluative data about minors; hidden from students by design |
| Points, streaks, titles, MVP | `students`, `squad_bonuses`, `code_cracks` | Gamification |
| Push-notification endpoints and keys | `push_subscriptions`, `staff_push_subscriptions` | Device tokens; tied to a student id |
| Generated booklet text and photo picks | `student_booklets`, `book_photo_picks` | AI-written narrative about each student, built from their submissions |
| Rate-limit keys | `rate_limits` | Includes a SHA-256 hash of client IP for the teacher login |
| Teacher session | Cookie `by-teacher` (HMAC-signed, 8 h) | No server-side session table |
| Offline copy on the phone | IndexedDB `bishvil-yisrael-v1`, service-worker cache | Drafts and cached state stay on the device |

No parent names or contact details are stored (stated in the privacy page).

## Data sent to outside services
| Service | What leaves | Condition |
|---|---|---|
| Google Gemini API (`@google/genai`) | Student answers/captions (scoring, grading, booklet narrative), dictated audio (`/api/transcribe`), class-level summaries | Only when `AI_PROCESSING_ENABLED=true`; daily cap `AI_DAILY_CALL_LIMIT`. **Children's text and voice go to an external AI provider; region and retention terms not recorded** |
| Supabase | All database rows, auth identities | Region of the live project is not recorded in the repo |
| Cloudflare R2 | Photos and audio | Bucket is private; reads use 2-hour signed URLs, writes use 5-minute presigned PUTs |
| Vercel | Runs the app and a daily cron (`/api/cron/morning`, 05:00 UTC); request logs | Hosting region not recorded |
| Browser push services (via `web-push`) | Notification payload to each subscribed device | Opt-in |

## Retention and deletion
- No automatic retention limit. Data stays until an admin uses `delete_students` (removes rows and R2 files, best effort).
- Privacy page says data is deleted or transferred at project end, by agreement. No export-to-school tool for the school as data controller.
- No per-student parental-consent record is stored anywhere.

## Gaps to close before approval (candidates for Phase 1+)
1. Identity: no roster; a student can enrol under any name and any class.
2. Consent: no recorded consent (student/parent/school) in the data model.
3. Retention: no schedule, no automatic deletion, no school-side export.
4. AI processing: region, provider terms and approval path undocumented; switch is off by default (good).
5. Audit: no log of who viewed or changed which student's data.
6. Data location: confirm Supabase/Vercel/R2/Gemini regions against the Ministry's hosting requirements.
