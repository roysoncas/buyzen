# File Map

**Status:** Reconciled against `c:\buyzen` on 2026-12-04 (Phase 1 Admin Panel + Phase 2 Customer Website + Phase 3 Staff Portal complete).

## Real Repository Tree (`c:\buyzen`)
- `database_setup.sql` – Consolidated 27-section Supabase PostgreSQL script (Phases 1–3).
- `phase2_customer_migration.sql` – Standalone additive Phase 2 Customer migration.
- `phase3_staff_migration.sql` – Standalone additive Phase 3 Staff Panel, RBAC override, tasks, support, shipment & monitoring migration.
- `SUPABASE_SETUP_GUIDE.md` & `README.md` – Setup & run guides.
- `Ref/` – Untouched original specification & logo archive.
- `.ai/` – Persistent project memory (14 documents).
- `frontend/` – React 19 + Vite 6 + JavaScript + Tailwind CSS 4 unified application:
  - `frontend/public/brand/buyzen-logo.png` & `frontend/public/seed-products/` (33 verified electronics photos for sample catalogue expansion).
  - `frontend/src/App.jsx` – Code-split router for `/` (Storefront), `/staff/*` (Staff Portal), and `/admin/*` (Admin Console).
  - `frontend/src/features/auth/` – `AuthContext.jsx` (role + individual override permissions + active status check), `LoginPage.jsx`, `ProtectedAdminRoute.jsx`.
  - `frontend/src/features/storefront/` – Phase 2 Customer Storefront (+ customer ticket submission in `SupportPage.jsx`).
  - `frontend/src/features/staff_portal/` (Phase 3 Staff Panel):
    - `StaffLayout.jsx`, `services/staffService.js`
    - `auth/StaffLoginPage.jsx`, `auth/ProtectedStaffRoute.jsx`
    - `pages/`: `StaffDashboardPage.jsx`, `StaffTasksPage.jsx`, `StaffNotificationsPage.jsx`, `StaffOrdersPage.jsx`, `StaffProductsPage.jsx`, `StaffInventoryPage.jsx`, `StaffDeliveryPage.jsx`, `StaffSupportPage.jsx`, `StaffFinancePage.jsx`, `StaffReportsPage.jsx`, `StaffProfilePage.jsx`.
  - `frontend/src/features/` (Phase 1 Admin Panel + Phase 3 Monitoring Extensions):
    - `staff/StaffPage.jsx` (individual overrides, task assignment, staff performance/logs), `orders/OrdersPage.jsx` (staff order assignment), `products/ProductsPage.jsx` (change-request approval queue + sample catalogue pack), plus `dashboard/`, `brands/`, `categories/`, `suppliers/`, `inventory/`, `taxes/`, `promotions/`, `customers/`, `banners/`, `shipping/`, `settings/`, `notifications/`.
