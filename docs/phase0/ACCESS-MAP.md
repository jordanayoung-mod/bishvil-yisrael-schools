# Access map

## Roles
| Role | How they get in | What they can reach |
|---|---|---|
| Student | Types name + class; Supabase anonymous auth per device | Own row in `students` (RLS `own_student`), own submissions via server API with private fields stripped, station content, class leaderboard |
| Class teacher | Shared **TEACHER_CODE** (one code for all class teachers) then picks a class; HMAC cookie `by-teacher`, 8 h | Own class only (`classOf(access)`), photos ZIP, booklet build, flags, class message |
| Admin | **TEACHER_ADMIN_PIN** (one PIN); same cookie with role `admin` | Whole grade; delete students, unlock stations and release clues, settings (pause, broadcast), golden hour, MVP, rescoring, daily plan, race teaser, early game, push |
| Cron | `Authorization: Bearer CRON_SECRET` from Vercel Cron | `/api/cron/morning` only |
| Server | `SUPABASE_SERVICE_ROLE_KEY`, R2 keys, Gemini key | Everything; used inside API routes only (`server-only`) |

## Controls observed
- RLS enabled on every table; students have SELECT only on their own `students` row and `app_settings`; all other reads and all writes go through server routes with the service role.
- Mutating RPCs (`award_*`, `set_mvp`, `consume_rate_limit`, …) are revoked from anon/authenticated and granted to service role only.
- All non-GET API calls pass `sameOrigin()`; handlers are wrapped in `api()` with generic 500 messages.
- Rate limits via `rate_limits` (teacher login 40/15 min per hashed IP, uploads 100, photo ZIP 20/h per class).
- Teacher cookie: httpOnly, secure in production, sameSite strict.
- R2 bucket private; uploads by 5-minute presigned PUT; reads by 2-hour signed GET.

## Weak points found
1. **One shared teacher code and one admin PIN.** No per-person accounts, no individual revocation, no audit trail of who did what.
2. **The cookie is signed with `SUPABASE_SERVICE_ROLE_KEY`.** Rotating the database key logs everyone out and one secret serves two purposes. Use a separate session secret.
3. **Student identity is unverified** (see DATA-INVENTORY).
4. **IP for rate limits comes from `x-forwarded-for`**; the code comment notes the host must overwrite it. Verify on Vercel.
5. **No MFA, no lockout beyond the rate limit, no session list.**
6. **Admin can delete students (and their R2 files) with no soft-delete or undo.**
7. Station unlock codes (four-digit years) are stored in `schema.sql`; they are game content, not security secrets, but they sit in the repo.
