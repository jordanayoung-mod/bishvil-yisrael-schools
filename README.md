# בשביל ישראל · AMIT Modi'in

© 2026 Jordana Young. All rights reserved. Built by [Jordana Young](https://aiwithjordana.com) · [jordanayoung@gmail.com](mailto:jordanayoung@gmail.com). See [LICENSE](./LICENSE).

Hebrew RTL, offline-first Next.js 15 application for the grade-10 identity journey, December 13–23, 2026.

## What is included

- Ten Hebrew station missions, tactical mobile/desktop route, class XP/completion totals and three-pillar balance.
- Mobile-first touch navigation, 44 px controls, 16 px form inputs to avoid iPhone focus zoom, safe-area-aware bottom navigation, separate camera/gallery selection, and iOS/Android install icons.
- Supabase anonymous authentication with name/class enrollment. Student records belong to `auth.uid()`; names are **not** passwords.
- IndexedDB drafts and original photos, explicit offline submission queue, reconnect/foreground retry, and a production service worker that precaches the application chunks and fonts.
- Immediate field checks (every field and a photo are required); a Gemini review adds short feedback only and never rejects a submission, so a mission is accepted as soon as it is complete. 100 base XP, 50 First Wave XP, optional side quests (awarded when the required media is attached), one-attempt 75 XP trivia and atomic class bonuses.
- Presigned R2 uploads: WebP preview at most **400 KiB**, plus the original JPEG bytes (other supported image formats are converted at full pixel dimensions).
- Hebrew voice transcription, 15-second optional audio capture, six-question final synthesis, 100-point AI rubric and downloadable personal PDF.
- `/teacher`: PIN session, status matrix, station unlocks/PIN reveal, settings/broadcast, sensitivity queue, rubric override and UTF-8 Excel-compatible CSV.
- `/admin/print-book`: staff-only AI synthesis, six attributed quotes and six original-resolution photos per stop, inclusion checks, closing sentences and 43–60 A4 pages. Each station has a two-page editorial spread plus two photo pages.

## Local setup

Requires Node.js **22.18+** and npm. Node 24 is recommended.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open `http://127.0.0.1:3000`. Without environment values the home and first station work as an explicitly labeled local preview; previews never award points or pretend a submission was accepted. No sample student data is bundled.

For production/offline verification:

```sh
npm run build
npm start
```

`prebuild`/`predev` generate PNG install icons; `postbuild` generates a build-specific service worker and asset manifest. Serve the whole `.next` build **and** `public` directory; do not skip `postbuild`. The service worker is intentionally disabled in development.

## Supabase

1. Create a Supabase project.
2. In Authentication → Providers, enable **Anonymous Sign-Ins**. Configure Supabase per-IP signup limits. If enabling CAPTCHA, first add the school's approved CAPTCHA UI and pass its token to anonymous sign-in; the basic name/class flow does not embed a third-party CAPTCHA.
3. Execute **all of** [`supabase/schema.sql`](supabase/schema.sql) in the SQL editor on a **new** project. It includes the tables, indexes, RLS, triggers, RPC grants, realtime publication and all ten seeded stations/PINs/trivia questions.
4. Put the project URL and anonymous/publishable key in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side.
5. Student Realtime listens only to the non-personal `app_settings` row. Triggers signal score changes there; the authenticated state endpoint returns aggregate class data, never other students' identities. Teacher data refreshes every 15 seconds while visible.
6. Finalize the enrolled class roster **before missions are submitted**: “whole class” means the currently enrolled roster. Names/class cannot be edited by students after enrollment.

The schema is not an idempotent migration. Do not rerun it on a populated project. When station content changes, run `npm run seed:sql` to refresh the generated seed section, review it and apply a deliberate migration; `ON CONFLICT DO NOTHING` never overwrites live station state.

Postgres serializes scoring within a class. A false→true pass transition awards once; retries of `INSERT ... ON CONFLICT` cannot award twice. A unique class/station bonus awards +100 to every enrolled classmate once. Trivia rewards are separate from base `xp_earned`. `streak_count` counts passed stops (not consecutive calendar days). Squad copy deliberately says +100 rather than an inaccurate multiplier.

## Cloudflare R2

Create a private bucket (no public access) and a bucket-scoped S3 API token. Set:

```text
R2_ACCOUNT_ID
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
R2_BUCKET_NAME
NEXT_PUBLIC_R2_PUBLIC_URL
```

Example bucket CORS (replace the origin with the deployed app, and add your local origin only for development):

```json
[{
  "AllowedOrigins": ["https://your-school-app.example"],
  "AllowedMethods": ["PUT", "GET", "HEAD"],
  "AllowedHeaders": ["Content-Type"],
  "ExposeHeaders": ["ETag"],
  "MaxAgeSeconds": 3600
}]
```

GET CORS is necessary for personal PDF generation. Presigned PUT URLs expire after five minutes. Server-side object HEAD checks verify ownership, existence, size and the required preview/print content types. Files are limited to 25 MiB. The browser may not decode HEIC on every platform; use JPEG/PNG/WebP if conversion fails. No resampling can create genuine print detail that was absent from the source.

**Media is private.** The bucket has no public access and no custom public domain. Photos and audio are only reachable through short-lived (2-hour) signed links that the server issues to authenticated students and staff (`/api/state`, `/api/teacher`, `/api/mission-check`, `/api/synthesize-book`); links are re-issued on every load. Set `NEXT_PUBLIC_R2_PUBLIC_URL` to `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com/<R2_BUCKET_NAME>`. It is only a stable identifier prefix stored in the database, not a public address. Anyone who has a still-valid signed link can open it until it expires. Configure lifecycle cleanup for abandoned uploads and an agreed retention/deletion period.

## Gemini and privacy approval

Set `GEMINI_API_KEY`. External AI processing is disabled until the school explicitly approves it and sets `AI_PROCESSING_ENABLED=true`.

- Model: `gemini-3.5-flash-lite` by default (set `AI_MODEL` to override). The originally specified `gemini-2.5-flash` returns 404 "no longer available to new users" for new accounts. Requests send `thinkingConfig: { thinkingBudget: 0 }`.
- Server-only API key; JSON output is schema-validated. Invalid model output is an explicit error, not a pass.
- Mission review sends written responses, not profile names or photo URLs. Transcription sends the recorded audio. Journal grading sends the student's writing. Book synthesis sends de-identified takeaway text; do not assume free-form writing itself is anonymous.
- Teacher sensitivity flags are advisory, **not** a diagnosis or emergency-monitoring service. Resolved alerts retain a sensitivity reason and remain excluded from automatic book selection.
- **MVP is teacher-approved.** Gemini only stores an internal 0–100 score per submission, visible to staff in the dashboard matrix, student detail and CSV. After a station, the dashboard's "בחירת MVP" panel suggests up to three top-scoring candidates per class (never anything flagged as sensitive); the teacher ticks who to recognize and saves. Awarding is idempotent in Postgres (`set_mvp`), keeps `students.mvp_count` in step, and can be undone. Students see the 🔥 MVP badge the next time they open the app. Nothing is ranked or announced at submission time.
- AI grades remain suggestions until reviewed; teachers can override the final total without discarding the rubric.

**Spend ceiling.** Use a Gemini **Prepay** billing plan with auto-reload off: when the balance reaches $0 Google stops serving the keys (HTTP 402; billing lag is ~10 minutes). The app also enforces `AI_DAILY_CALL_LIMIT` (default 2500 calls/24h across all students) and shows a clear Hebrew message, keeping drafts, when either limit is hit. Set Cloudflare billing notifications for R2.

**Latency and zero cost are not guarantees.** Empty-field checks are local and synchronous. Gemini/network latency, quotas, cold starts, R2 storage and provider pricing vary; <1.2 seconds cannot honestly be guaranteed by an application setting. Provider processing has a 25-second timeout and errors preserve local drafts. Set provider budgets, usage alerts and rate limits before launch. The app does not set up paid services automatically.

## Teacher access and deployment

Set a long, unique `TEACHER_ADMIN_PIN` (the four-digit station PINs are not staff credentials). Login creates an eight-hour HttpOnly, SameSite=Strict, signed cookie. Production cookies require **HTTPS**. Use `npm run dev` for local PIN sessions over HTTP, or local HTTPS for production-session testing.

- Deploy as a Node-capable Next.js server, not a static export.
- Keep all non-`NEXT_PUBLIC_` values on the server. Never place service-role, R2, Gemini or staff credentials in the client or Git.
- Rebuild when changing any `NEXT_PUBLIC_` variable.
- The reverse proxy must overwrite `x-forwarded-for`; do not expose the origin server around it. Add edge request-size limits (10 MiB audio; JSON is stream-limited to 200 KB), TLS, and school-appropriate abuse controls.
- PIN authentication is a shared-credential compromise from the brief, not staff SSO. Rotate it after the event. Rotate the service-role key to revoke all existing staff cookies immediately.
- Use a **dedicated device/browser profile per student**. Supabase persists the anonymous session locally. Clearing browser data or moving devices loses that identity; there is no insecure “recover by name” feature. Arrange staff-assisted account recovery in Supabase before rollout.
- Offline queues run when the app is open/reopened or regains connectivity; a closed/suspended iOS app cannot be promised background execution.
- Shabbat enforcement is both server-side and client-side for **Dec 18, 16:00 → Dec 19, 18:00 Asia/Jerusalem**, or the manual setting. Server checks again after AI completion. The static seminar schedule replaces all student editing. A previously unknown manual setting cannot reach a fully offline device until it reconnects.

## Sources and print production

The actual booklet and official school logo were not provided. Cards explicitly label summaries as summaries; only short phrases supplied in the brief are quoted. Replace the summaries with licensed/approved excerpts in `src/lib/stations.ts` and the database through a migration before use. The print cover uses the school name, not an invented official logo.

The book refuses to silently omit a student, invent quotes, publish flagged material, or substitute previews for originals. It requires six approved contributions/photos per stop, at least one approved quote per enrolled student, and every student's final sentence. Additional voices use overflow pages; cohorts exceeding 60 pages are explicitly rejected for editorial splitting. The output is printable staff-reviewed material, not automatically distributed.

Print CSS uses physical A4 dimensions. CSS cannot set a photograph's DPI: preflight requires at least **2008×756 pixels** for each 170×64 mm image and blocks printing for low-resolution/missing media or overflowing pages. Review all photos/captions/consents, use A4 at 100% scale, disable browser headers/footers, and select background graphics as needed.

Personal journal download renders Hebrew with the browser's fonts and produces a client-side PDF. It may take time/memory on low-end phones; a print dialog is also available. The cohort book uses browser print/PDF to preserve print typography and original images.

## Validation

```sh
npm run typecheck
npm test
npm run build
npm audit
```

Tests execute the actual schema in embedded PostgreSQL (PGlite), checking XP retries, whole-class bonus, immutable passed scores, trivia replay and RLS. Unit tests cover Israel-time boundaries, missing sub-questions, photo readiness, First Wave, inclusive quotation selection and CSV formula escaping.

The Apple Silicon native test binding is explicitly declared as an optional dependency to avoid npm dropping it from the lockfile. Other platforms skip it. Keep it aligned with the locked `rolldown` version when updating Vitest. Do not use `npm audit fix --force` to silently change the requested Next.js major.

Browser verification should include 320/375/390/430/768/1440 px, keyboard navigation, camera/microphone permissions, a second device for Realtime, offline reload/draft editing/reconnect, the exact Shabbat boundaries, and printed output. Local verification without credentials cannot certify live Supabase/R2/Gemini, real-device Safari capture, provider latency, or school content/consent approval.

### Real phones

Deploy to an **HTTPS** origin before trying camera, microphone or PWA installation on a phone. A plain `http://192.168...` LAN address is not a secure context and will disable these browser features. The default local server binds to loopback deliberately; it is not a public phone-testing URL.

In Android Chrome use the install prompt; in iPhone Safari choose Share → Add to Home Screen. Open once while connected and let the offline shell finish downloading before leaving coverage. The app preserves pinch zoom, uses 16 px inputs to prevent iPhone focus zoom, keeps 44 px tap targets and accounts for home-indicator safe areas. JPEG previews are decoded at preview resolution to reduce memory use while original JPEG bytes remain unchanged for print.
