# Origin

This repository is an independent copy of `jordanayoung-mod/bishvil-yisrael` (private), taken from `main` at commit `aa5d910` on 2026-12-29.

**Purpose:** development toward Misrad HaChinuch Educational Catalog approval, following `misrad-hachinuch-approval-build-spec-for-claude.md`.

**Rules**
- No real student data ever enters this repo, its database or its storage bucket: no names, photos, audio, exports or booklets. Synthetic seed data only.
- No production secrets are reused. This copy has its own Supabase project, R2 bucket, keys and teacher/admin credentials.
- The live app is not changed by work here. The two apps diverge on purpose; fixes are ported by hand and logged in `PORTED-FIXES.md`.
- History was not copied (clean start). It stays in the original repo.
