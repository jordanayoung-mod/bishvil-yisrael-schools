# Decisions needed before Phase 1

1. **Booklet in the Ministry-facing build.** The register flags 50 of 113 pages High. Choose:
   - A. Keep as-is everywhere (not recommended while permissions are missing).
   - B. Keep as-is on the live school app only; in the schools copy show High pages as link cards until permission arrives (recommended).
   - C. Run a permission campaign first and hold submission until the High pages are cleared.
   - D. Replace High pages with original content.
2. **Editor and contributors.** May I draft (Hebrew) a request to ליאור ציקוטאי for the source list and a written licence to the project?
3. **Rights-holder letters.** Should I draft the permission request letters and a tracking sheet? (You or the school send them; I do not contact anyone.)
4. **Illustrations.** Who produced the banners/cover art and with what tool? If unknown, regenerate with a tool whose terms are recorded.
5. **Logo.** Does the school/Amit network consent to the logo in an externally hosted product?
6. **Stock tile photo.** Who took it? (Empty credit.)
7. **Legal review.** Do you want a lawyer to review the register and the privacy/terms pages before submission?
8. **Phase 1 priorities** (proposed order): (a) per-teacher accounts, separate session secret, audit log; (b) roster-based student enrolment and consent record; (c) retention and school export/delete tools; (d) AI processing off by default in the schools build, with a documented provider/region decision; (e) complete `.env.example`.
9. **Hosting regions.** Supabase, Vercel, R2 and Gemini regions for the schools build, against the Ministry's requirements (I need the requirements document).
10. **Spec file.** Please upload `misrad-hachinuch-approval-build-spec-for-claude.md` so Phase 0 can be checked against it.
11. **Accounts.** New Supabase project, R2 bucket + scoped tokens, Vercel project and a staging subdomain you control (you create them; I will not create paid resources).
12. **GitHub settings** on this repo: turn on branch protection for `main`, secret scanning and push protection (I cannot set them).
