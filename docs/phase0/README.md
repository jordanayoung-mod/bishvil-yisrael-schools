# Phase 0 — audit (bishvil-yisrael-schools)

Audit date: 2026-12-29. Scope: the code in this repo as copied from `bishvil-yisrael` `main` at `aa5d910`. Nothing was run against live data and the booklet was not altered.

**Caveat:** `misrad-hachinuch-approval-build-spec-for-claude.md` was not available in the session. This Phase 0 follows the list in Jordana's instruction (data inventory, access map, env var list, secrets check, copyright register). Re-check against the spec's own Phase 0 checklist when it is supplied.

| File | What it is |
|---|---|
| DATA-INVENTORY.md | Every kind of personal data, where it lives, who sees it, which outside services receive it |
| ACCESS-MAP.md | Who can do what, how each role signs in, what protects each route |
| ENV-VARS.md | Every environment variable the code reads, and which are missing from `.env.example` |
| SECRETS-CHECK.md | Secret scan result and weak spots in how secrets are used |
| COPYRIGHT-REGISTER.md | Summary of the register and how to read it |
| copyright-register-booklet.csv | One row per booklet page (113) |
| copyright-register-other.csv | All other third-party text, image, font, code and recording items |
| DECISIONS-NEEDED.md | What must be decided before Phase 1 |
