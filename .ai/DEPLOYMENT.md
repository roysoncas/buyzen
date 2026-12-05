# Deployment

**Status:** Excluded from Phase 1 per Master Prompt Section 4 (*"Production deployment"* excluded). Local development + Supabase Free tier setup only.

## Local & Supabase Configuration
- **Database, Auth & Storage:** Supabase project initialized manually by the user via `database_setup.sql` (follow `SUPABASE_SETUP_GUIDE.md`).
- **Frontend local server:** `npm.cmd run dev` inside `c:\buyzen\frontend` (`http://127.0.0.1:5173`).

## Required Environment Variables (Names Only — Never Commit Values)
- `VITE_SUPABASE_URL` — Supabase Project URL (`frontend/.env`, safe for browser).
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy `VITE_SUPABASE_ANON_KEY`) — Supabase Publishable key (`frontend/.env`, safe for browser with strict RLS enabled).
- **NEVER** place `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env` or anywhere in client-side code.

## Pre-Production Checklist (Deferred to Final Deployment Phase)
- Separate development and production Supabase projects.
- Confirm free-tier limits (storage, egress, 7-day inactivity pausing) or approved paid plan before launch.
- Configure HTTPS production domain, Supabase Auth Site URL & Redirect URLs.
- Verify RLS on all public tables and Storage buckets before opening public storefront access.
- Verify GST registration and legal business details before enabling tax invoice issuance.
- Configure automated backups and tested restore procedures.
