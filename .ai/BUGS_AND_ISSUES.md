# Bugs and Issues

No verified software defects in the Phase 1 Admin Panel build (live Supabase end-to-end QA pending user execution of `database_setup.sql`).

## Open Risks & Operational Notes (Not Software Bugs)
1. **Live database not yet created:** `database_setup.sql` must be run manually by the user in Supabase SQL Editor (`SUPABASE_SETUP_GUIDE.md`).
2. **Windows PowerShell ExecutionPolicy:** Running `npm` directly is blocked by Windows script execution policy (`npm.ps1`); use `npm.cmd` in PowerShell (documented in `README.md`).
3. **Git repository not initialized:** `c:\buyzen` does not have `.git/` initialized yet and `git` CLI is not on PATH.
4. **GST registration status unknown (`D-013`):** Kept safely unconfigured (`is_gst_registered = false`, 0 tax slabs seeded) to avoid fabricated legal claims.
5. **Main vendor bundle size note:** Vite reports the core `index-*.js` chunk (React + Router + `@supabase/supabase-js` + Lucide runtime) at ~545 kB raw (~157 kB gzipped), while all 15 Admin Panel pages are cleanly lazy-loaded in 5–31 kB chunks. Further vendor splitting (`manualChunks`) can be added in production optimization if needed.

For each real bug found during live QA, record: ID, severity, date found, reproduction steps, expected/actual behaviour, affected files, root cause, fix, test evidence, and status.
