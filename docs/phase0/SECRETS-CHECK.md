# Secrets check

Scope: the 255 tracked files of this repo (single commit, no history).

**Result: no secrets found.**
- Patterns searched: JWTs (`eyJhbGci…`), `sk-ant-`, AWS key ids, PEM blocks, `service_role` literals, long high-entropy strings, assignments like `code|pin|secret|password|token = "…"`.
- Only hits: variable names in `.env.example`, README text and `src/lib/server.ts` reading `env("SUPABASE_SERVICE_ROLE_KEY")`.
- No `.env` files, key files, exports, CSVs, audio or PPTX files tracked.
- Removed before the first commit: `supabase/.temp/` (held the live Supabase project ref). `scripts/r2-cors.json` now has a placeholder origin instead of the live domain.
- `.gitignore` now also blocks `.env*` (except `.env.example`), `*.pem`, `*.key`, `*.csv`, audio, `*.zip`, `*.pptx`, `*.bundle`, dumps and export folders.
- A gitleaks GitHub Action (`.github/workflows/gitleaks.yml`) runs on push and pull request. GitHub secret scanning and push protection still need to be switched on in repo settings (Jordana).

Notes
- Not scanned: Vercel/Supabase/Cloudflare dashboards (no access), the live deployment's environment variables.
- Station unlock codes are in `schema.sql`; they are game content.
- Weak practices found are listed in ACCESS-MAP.md (shared codes, cookie signed by the DB root key).
