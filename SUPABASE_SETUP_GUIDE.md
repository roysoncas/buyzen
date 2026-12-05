# BUYZEN — Manual Supabase Database Setup & Verification Guide

> **Important:** The AI coding agent does **not** execute SQL against your Supabase project. Database creation remains **pending** until you run `database_setup.sql` manually in Supabase SQL Editor and confirm the verification output below.

---

## 1. Supabase Project Prerequisites
1. Create a free Supabase account at [https://supabase.com](https://supabase.com).
2. Click **New project**, choose a project name (e.g., `buyzen-admin-dev`), set a strong database password (store it safely in a password manager — never commit it to Git), and pick the closest region (e.g., **Mumbai `ap-south-1`** for India).
3. Wait until the project status shows **Healthy** (usually 1–2 minutes).
4. Note your frontend keys from **Project Settings → API** (or **Connect → Vite**):
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **Publishable key** (`VITE_SUPABASE_PUBLISHABLE_KEY`, or legacy `VITE_SUPABASE_ANON_KEY`)
   - **NEVER copy or expose the `service_role` secret key in `frontend/.env`!**

---

## 2. Fresh-Project Assumptions
- `database_setup.sql` is designed for a **fresh Supabase PostgreSQL 15+ project** where the `public` schema has no conflicting tables named `products`, `orders`, `categories`, `brands`, `staff_members`, etc.
- Supabase Auth (`auth.users`) and Supabase Storage (`storage.buckets`, `storage.objects`) are pre-installed by Supabase.

---

## 3. Exact SQL Editor Execution Steps
1. Open your Supabase Dashboard → **SQL Editor** (left sidebar) → click **+ New query**.
2. Open [database_setup.sql](database_setup.sql) on your computer, select all (`Ctrl+A`), and copy (`Ctrl+C`).
3. Paste the entire script into the Supabase SQL Editor.
4. Click **Run** (or press `Ctrl+Enter`).
5. Wait for completion (usually 2–5 seconds). The final verification query at the bottom will automatically return a single summary row.

---

## 4. Warnings About Rerunning the Script
- Most definitions use `IF NOT EXISTS`, `CREATE OR REPLACE`, `DROP POLICY IF EXISTS`, and `ON CONFLICT DO NOTHING` so rerunning on a clean dev project is generally safe.
- **Do NOT blindly rerun on a live/production database** after custom schema changes without taking a backup first, because `DROP TRIGGER IF EXISTS` / `DROP POLICY IF EXISTS` briefly recreates triggers and policies.
- Seed statements (`ON CONFLICT DO NOTHING`) will **not** overwrite settings or categories you edited in the Admin Panel.

---

## 5. First-Admin Bootstrap (Mandatory — Manual Process)
No default admin email or password is seeded. After `database_setup.sql` succeeds:
1. Go to **Supabase Dashboard → Authentication → Users** → click **Add user** → **Create new user**.
2. Enter your real admin email and strong password, enable **Auto Confirm User**, and click **Create user**.
3. Click the newly created user and copy their **User UID** (UUID).
4. Open a **new SQL Editor tab** and run (replacing `<YOUR-AUTH-USER-UUID>`):

```sql
UPDATE public.user_profiles
   SET full_name = 'Primary Super Admin',
       is_customer = FALSE
 WHERE id = '<YOUR-AUTH-USER-UUID>';

INSERT INTO public.staff_members (user_id, role_code, is_active, department, notes)
VALUES (
  '<YOUR-AUTH-USER-UUID>',
  'super_admin',
  TRUE,
  'Administration',
  'Initial manual Super Admin bootstrap'
)
ON CONFLICT (user_id) DO UPDATE
SET role_code = 'super_admin',
    is_active = TRUE;
```

---

## 6. Verification Queries & Expected Results
If you want to inspect each check separately, run the queries from **Section 25** of `database_setup.sql`.

### Expected Final Summary Row
| Column | Expected Value | Meaning |
|---|---|---|
| `total_public_tables` | **27** | All normalized Phase 1 tables created |
| `rls_enabled_tables` | **27** | Every public table has Row Level Security enabled |
| `public_rls_policies` | **>= 38** | Non-recursive least-privilege RLS policies active |
| `storage_buckets_count` | **4** | `product-images`, `brand-assets`, `category-assets`, `homepage-banners` |
| `roles_count` | **6** | Super Admin, Product/Order/Delivery Manager, Support, Accountant |
| `permissions_count` | **26** | Granular RBAC permissions loaded |
| `categories_count` | **29** | 7 BUYZEN parent categories + 22 subcategories |
| `attributes_count` | **4** | `colour`, `ram`, `storage`, `model_size` |
| `products_count` | **0** | Zero fake products seeded |
| `orders_count` | **0** | Zero fake orders seeded |
| `tax_categories_count` | **0** | Zero fabricated GST rates or HSN codes seeded |

### Verify First-Admin Promotion
```sql
SELECT sm.user_id, up.email, sm.role_code, sm.is_active
FROM public.staff_members sm
JOIN public.user_profiles up ON up.id = sm.user_id;
```
Expected: 1 row showing your email, `super_admin`, and `is_active = true`.

---

## 7. Dashboard Configuration Not Performed by SQL
1. **Authentication → URL Configuration:** Set **Site URL** to `http://127.0.0.1:5173` (or `http://localhost:5173`) and add both to **Redirect URLs** for local development.
2. **Authentication → Providers → Email:** Ensure **Email** provider is enabled. *(Disable public signups if you want the Phase 1 project strictly invite/admin-only until Phase 2/3 customer registration is built.)*
3. **Frontend `.env` file:** Copy `frontend/.env.example` to `frontend/.env` and paste your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## 8. Troubleshooting
- **`permission denied for schema storage` or `storage.objects` policy error:** Ensure you are executing the SQL inside Supabase Dashboard's **SQL Editor** (which runs as `postgres` owner role), not via a restricted database user.
- **`duplicate key value violates unique constraint` on `staff_members`:** Use the `ON CONFLICT (user_id) DO UPDATE` statement in Step 5 above.
- **Admin login says "Access denied / Not an active staff account":** Verify your auth user UUID exists in `public.staff_members` with `is_active = TRUE` using the verification query in Section 6.
- **Image upload fails with `403` / RLS error:** Confirm the signed-in staff user's role has the required write permission (`products.write`, `brands.write`, `categories.write`, or `banners.write`) and the file is JPEG, PNG, or WebP under 5 MB.
- **Free tier paused project:** Supabase Free projects pause after 7 days of inactivity; restore it from the Supabase Dashboard before testing.
