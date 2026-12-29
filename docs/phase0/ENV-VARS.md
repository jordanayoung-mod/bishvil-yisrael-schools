# Environment variables

Names only; never put values in the repo. Every variable the code reads, with whether `.env.example` lists it.

| Variable | Purpose | In .env.example? |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL | yes |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Public client key | yes |
| SUPABASE_SERVICE_ROLE_KEY | Server-only DB root key; also signs the teacher cookie | yes |
| GEMINI_API_KEY | Google Gemini | yes |
| AI_PROCESSING_ENABLED | Master switch (false by default) | yes |
| AI_DAILY_CALL_LIMIT | Daily cap on AI calls | yes |
| AI_MODEL | Model id | yes |
| R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME | Cloudflare R2 | yes |
| NEXT_PUBLIC_R2_PUBLIC_URL | Stable key prefix stored in the DB (bucket stays private) | yes |
| TEACHER_ADMIN_PIN | Admin login | yes |
| **TEACHER_CODE** | Class-teacher login | **MISSING** |
| **CRON_SECRET** | Authorises the Vercel cron | **MISSING** |
| **NEXT_PUBLIC_VAPID_PUBLIC_KEY** | Web-push public key | **MISSING** |
| **VAPID_PRIVATE_KEY** | Web-push private key | **MISSING** |
| **VAPID_SUBJECT** | Web-push contact (mailto:) | **MISSING** |
| NODE_ENV | Set by the platform | n/a |
| BOOKLET_FIXTURE, BOOKLET_OUT | Test-only (render tests) | n/a |

Fix in Phase 1: add the five missing names to `.env.example`. For the schools copy every value must be new (new Supabase project, new R2 bucket/tokens, new VAPID pair, new teacher/admin codes, new cron secret).
