import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AdminLayout } from './components/layout/AdminLayout'
import { Skeleton } from './components/ui/FeedbackStates'
import { ToastProvider } from './hooks/useToast'
import { I18nProvider } from './lib/i18n'
import { ThemeProvider } from './lib/theme'
import { AuthProvider } from './features/auth/AuthContext'
import { LoginPage } from './features/auth/LoginPage'
import { ProtectedAdminRoute } from './features/auth/ProtectedAdminRoute'
import { StoreProvider } from './features/storefront/StoreContext'
import { StoreLayout } from './features/storefront/StoreLayout'
import { ProtectedStaffRoute } from './features/staff_portal/auth/ProtectedStaffRoute'
import { StaffLoginPage } from './features/staff_portal/auth/StaffLoginPage'
import { StaffLayout } from './features/staff_portal/StaffLayout'

// Customer Storefront Pages (Phase 2)
const StoreHomePage = lazy(() =>
  import('./features/storefront/StoreHomePage').then((m) => ({ default: m.StoreHomePage })),
)
const ShopPage = lazy(() =>
  import('./features/storefront/ShopPage').then((m) => ({ default: m.ShopPage })),
)
const CategoriesDirectoryPage = lazy(() =>
  import('./features/storefront/CategoriesDirectoryPage').then((m) => ({
    default: m.CategoriesDirectoryPage,
  })),
)
const CategoryDetailPage = lazy(() =>
  import('./features/storefront/CategoryDetailPage').then((m) => ({
    default: m.CategoryDetailPage,
  })),
)
const BrandDetailPage = lazy(() =>
  import('./features/storefront/BrandDetailPage').then((m) => ({ default: m.BrandDetailPage })),
)
const ProductDetailPage = lazy(() =>
  import('./features/storefront/ProductDetailPage').then((m) => ({
    default: m.ProductDetailPage,
  })),
)
const DealsPage = lazy(() =>
  import('./features/storefront/DealsPage').then((m) => ({ default: m.DealsPage })),
)
const CartPage = lazy(() =>
  import('./features/storefront/CartPage').then((m) => ({ default: m.CartPage })),
)
const ComparePage = lazy(() =>
  import('./features/storefront/ComparePage').then((m) => ({ default: m.ComparePage })),
)
const WishlistPage = lazy(() =>
  import('./features/storefront/WishlistPage').then((m) => ({ default: m.WishlistPage })),
)
const CheckoutPage = lazy(() =>
  import('./features/storefront/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
)
const CustomerAuthPage = lazy(() =>
  import('./features/storefront/CustomerAuthPage').then((m) => ({ default: m.CustomerAuthPage })),
)
const AccountPage = lazy(() =>
  import('./features/storefront/AccountPage').then((m) => ({ default: m.AccountPage })),
)
const OrderDetailPage = lazy(() =>
  import('./features/storefront/OrderDetailPage').then((m) => ({ default: m.OrderDetailPage })),
)
const SupportPage = lazy(() =>
  import('./features/storefront/SupportPage').then((m) => ({ default: m.SupportPage })),
)
const PolicyPage = lazy(() =>
  import('./features/storefront/PolicyPage').then((m) => ({ default: m.PolicyPage })),
)

// Staff Portal Pages (Phase 3 — hosted under /staff/*)
const StaffDashboardPage = lazy(() =>
  import('./features/staff_portal/pages/StaffDashboardPage').then((m) => ({
    default: m.StaffDashboardPage,
  })),
)
const StaffTasksPage = lazy(() =>
  import('./features/staff_portal/pages/StaffTasksPage').then((m) => ({
    default: m.StaffTasksPage,
  })),
)
const StaffNotificationsPage = lazy(() =>
  import('./features/staff_portal/pages/StaffNotificationsPage').then((m) => ({
    default: m.StaffNotificationsPage,
  })),
)
const StaffOrdersPage = lazy(() =>
  import('./features/staff_portal/pages/StaffOrdersPage').then((m) => ({
    default: m.StaffOrdersPage,
  })),
)
const StaffProductsPage = lazy(() =>
  import('./features/staff_portal/pages/StaffProductsPage').then((m) => ({
    default: m.StaffProductsPage,
  })),
)
const StaffInventoryPage = lazy(() =>
  import('./features/staff_portal/pages/StaffInventoryPage').then((m) => ({
    default: m.StaffInventoryPage,
  })),
)
const StaffDeliveryPage = lazy(() =>
  import('./features/staff_portal/pages/StaffDeliveryPage').then((m) => ({
    default: m.StaffDeliveryPage,
  })),
)
const StaffSupportPage = lazy(() =>
  import('./features/staff_portal/pages/StaffSupportPage').then((m) => ({
    default: m.StaffSupportPage,
  })),
)
const StaffFinancePage = lazy(() =>
  import('./features/staff_portal/pages/StaffFinancePage').then((m) => ({
    default: m.StaffFinancePage,
  })),
)
const StaffReportsPage = lazy(() =>
  import('./features/staff_portal/pages/StaffReportsPage').then((m) => ({
    default: m.StaffReportsPage,
  })),
)
const StaffProfilePage = lazy(() =>
  import('./features/staff_portal/pages/StaffProfilePage').then((m) => ({
    default: m.StaffProfilePage,
  })),
)

// Admin Panel Pages (Phase 1 — hosted under /admin/*)
const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const ProductsPage = lazy(() =>
  import('./features/products/ProductsPage').then((m) => ({ default: m.ProductsPage })),
)
const BrandsPage = lazy(() =>
  import('./features/brands/BrandsPage').then((m) => ({ default: m.BrandsPage })),
)
const CategoriesPage = lazy(() =>
  import('./features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage })),
)
const SuppliersPage = lazy(() =>
  import('./features/suppliers/SuppliersPage').then((m) => ({ default: m.SuppliersPage })),
)
const InventoryPage = lazy(() =>
  import('./features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })),
)
const TaxesPage = lazy(() =>
  import('./features/taxes/TaxesPage').then((m) => ({ default: m.TaxesPage })),
)
const CouponsPage = lazy(() =>
  import('./features/promotions/CouponsPage').then((m) => ({ default: m.CouponsPage })),
)
const OrdersPage = lazy(() =>
  import('./features/orders/OrdersPage').then((m) => ({ default: m.OrdersPage })),
)
const PaymentsPage = lazy(() =>
  import('./features/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
)
const CustomersPage = lazy(() =>
  import('./features/customers/CustomersPage').then((m) => ({ default: m.CustomersPage })),
)
const StaffPage = lazy(() =>
  import('./features/staff/StaffPage').then((m) => ({ default: m.StaffPage })),
)
const BannersPage = lazy(() =>
  import('./features/banners/BannersPage').then((m) => ({ default: m.BannersPage })),
)
const ShippingPage = lazy(() =>
  import('./features/shipping/ShippingPage').then((m) => ({ default: m.ShippingPage })),
)
const SettingsPage = lazy(() =>
  import('./features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const NotificationsPage = lazy(() =>
  import('./features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
)

function RouteFallback() {
  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-4 p-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-44 w-full" />
    </div>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <StoreProvider>
              <BrowserRouter>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    {/* CUSTOMER STOREFRONT ROUTES (/) */}
                    <Route element={<StoreLayout />}>
                      <Route index element={<StoreHomePage />} />
                      <Route path="shop" element={<ShopPage />} />
                      <Route path="search" element={<ShopPage />} />
                      <Route path="categories" element={<CategoriesDirectoryPage />} />
                      <Route path="category/:slug" element={<CategoryDetailPage />} />
                      <Route path="brand/:slug" element={<BrandDetailPage />} />
                      <Route path="product/:slug" element={<ProductDetailPage />} />
                      <Route path="deals" element={<DealsPage />} />
                      <Route path="cart" element={<CartPage />} />
                      <Route path="compare" element={<ComparePage />} />
                      <Route path="wishlist" element={<WishlistPage />} />
                      <Route path="checkout" element={<CheckoutPage />} />
                      <Route path="login" element={<CustomerAuthPage initialMode="signin" />} />
                      <Route path="register" element={<CustomerAuthPage initialMode="signup" />} />
                      <Route path="forgot-password" element={<CustomerAuthPage initialMode="forgot" />} />
                      <Route path="reset-password" element={<CustomerAuthPage initialMode="reset" />} />
                      <Route path="account" element={<AccountPage defaultTab="profile" />} />
                      <Route path="account/profile" element={<AccountPage defaultTab="profile" />} />
                      <Route path="account/addresses" element={<AccountPage defaultTab="addresses" />} />
                      <Route path="account/orders" element={<AccountPage defaultTab="orders" />} />
                      <Route path="account/orders/:id" element={<OrderDetailPage />} />
                      <Route path="support" element={<SupportPage />} />
                      <Route path="policies/:type" element={<PolicyPage />} />
                    </Route>

                    {/* STAFF PORTAL ROUTES (/staff/*) */}
                    <Route path="/staff/login" element={<StaffLoginPage />} />
                    <Route
                      path="/staff"
                      element={
                        <ProtectedStaffRoute>
                          <StaffLayout />
                        </ProtectedStaffRoute>
                      }
                    >
                      <Route index element={<StaffDashboardPage />} />
                      <Route path="tasks" element={<StaffTasksPage />} />
                      <Route path="notifications" element={<StaffNotificationsPage />} />
                      <Route path="reports" element={<StaffReportsPage />} />
                      <Route path="profile" element={<StaffProfilePage />} />
                      <Route
                        path="orders"
                        element={
                          <ProtectedStaffRoute permission="orders.read">
                            <StaffOrdersPage />
                          </ProtectedStaffRoute>
                        }
                      />
                      <Route
                        path="products"
                        element={
                          <ProtectedStaffRoute permission="products.read">
                            <StaffProductsPage />
                          </ProtectedStaffRoute>
                        }
                      />
                      <Route
                        path="inventory"
                        element={
                          <ProtectedStaffRoute permission="inventory.read">
                            <StaffInventoryPage />
                          </ProtectedStaffRoute>
                        }
                      />
                      <Route
                        path="delivery"
                        element={
                          <ProtectedStaffRoute
                            anyPermissions={['delivery.view', 'delivery.update', 'delivery.dispatch', 'shipments.manage', 'shipping.update']}
                          >
                            <StaffDeliveryPage />
                          </ProtectedStaffRoute>
                        }
                      />
                      <Route
                        path="support"
                        element={
                          <ProtectedStaffRoute
                            anyPermissions={['support.view', 'support.manage', 'customers.read']}
                          >
                            <StaffSupportPage />
                          </ProtectedStaffRoute>
                        }
                      />
                      <Route
                        path="finance"
                        element={
                          <ProtectedStaffRoute anyPermissions={['finance.view', 'reports.view']}>
                            <StaffFinancePage />
                          </ProtectedStaffRoute>
                        }
                      />
                    </Route>

                    {/* ADMIN PANEL ROUTES (/admin/*) */}
                    <Route path="/admin/login" element={<LoginPage />} />
                    <Route
                      path="/admin"
                      element={
                        <ProtectedAdminRoute>
                          <AdminLayout />
                        </ProtectedAdminRoute>
                      }
                    >
                      <Route index element={<DashboardPage />} />
                      <Route
                        path="products"
                        element={
                          <ProtectedAdminRoute permission="products.read">
                            <ProductsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="brands"
                        element={
                          <ProtectedAdminRoute permission="brands.read">
                            <BrandsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="categories"
                        element={
                          <ProtectedAdminRoute permission="categories.read">
                            <CategoriesPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="suppliers"
                        element={
                          <ProtectedAdminRoute permission="suppliers.read">
                            <SuppliersPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="inventory"
                        element={
                          <ProtectedAdminRoute permission="inventory.read">
                            <InventoryPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="taxes"
                        element={
                          <ProtectedAdminRoute permission="taxes.read">
                            <TaxesPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="coupons"
                        element={
                          <ProtectedAdminRoute permission="coupons.read">
                            <CouponsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="orders"
                        element={
                          <ProtectedAdminRoute permission="orders.read">
                            <OrdersPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="payments"
                        element={
                          <ProtectedAdminRoute permission="orders.read">
                            <PaymentsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="customers"
                        element={
                          <ProtectedAdminRoute permission="customers.read">
                            <CustomersPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="staff"
                        element={
                          <ProtectedAdminRoute permission="staff.manage">
                            <StaffPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="banners"
                        element={
                          <ProtectedAdminRoute permission="banners.read">
                            <BannersPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="shipping"
                        element={
                          <ProtectedAdminRoute permission="shipping.read">
                            <ShippingPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route
                        path="settings"
                        element={
                          <ProtectedAdminRoute permission="settings.read">
                            <SettingsPage />
                          </ProtectedAdminRoute>
                        }
                      />
                      <Route path="notifications" element={<NotificationsPage />} />
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </StoreProvider>
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}

export default App
