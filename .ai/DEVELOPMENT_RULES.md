# Development Rules

1. Inspect before editing. Preserve existing repository work and `Ref/` archive.
2. Confirmed implementation stack: React + Vite + JavaScript + HTML + CSS + Tailwind CSS + Supabase (Auth, PostgreSQL, RLS, Storage). Do not reintroduce Flask, MySQL, or Next.js.
3. Label requirements Confirmed, Recommended, or Open. Ask before high-impact undecided choices.
4. Build in small, testable modules; do not introduce features excluded from the active phase.
5. Enforce all authorization and business invariants in PostgreSQL RLS, CHECK constraints, and atomic `SECURITY DEFINER` RPCs — frontend guards are UI convenience only.
6. Never expose the Supabase `service_role` key in frontend code or commit `.env` files.
7. Never store plaintext passwords, create custom password tables, or auto-grant administrator privileges on signup.
8. Never hardcode admin credentials or seed fake customers, orders, suppliers, GSTINs, tax rates, or revenue.
9. Never execute SQL directly against the user's Supabase project; provide `database_setup.sql` and manual execution/verification guides, and never claim the live database exists until the user confirms execution.
10. Use PostgreSQL `NUMERIC` for monetary values; never floating-point types.
11. Preserve historical orders, order items, payments, and audit logs using snapshots and `ON DELETE RESTRICT` (archive products instead of destructive deletes).
12. Prevent negative stock via constraints and atomic row-locked adjustments (`admin_adjust_stock`).
13. Do not claim a document is a legally compliant GST invoice without verified business and GST registration data.
14. Use original/licensed assets; do not copy Voltix assets or identity.
15. Build accessible, responsive UI tested across `320px`, `375px`, `768px`, `1024px`, and `1440px` with keyboard support, visible focus states, reduced-motion support, and Light/Dark modes.
16. Always include loading, empty, error, disabled, and success states. Never ship dead buttons or fake CRUD.
17. Run relevant builds/checks and report exact commands and observed results.
18. Update all affected `.ai/` documents after every meaningful change; keep `CURRENT_STATE.md` accurate with one exact next action.
19. Do not deploy or incur paid costs without explicit user approval.
20. Explain technical changes and local run steps in beginner-friendly language.
