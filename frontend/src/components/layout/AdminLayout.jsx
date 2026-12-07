import { useEffect, useState } from 'react'
import {
  Activity,
  Award,
  Bell,
  Boxes,
  CreditCard,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  ReceiptIndianRupee,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Tag,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthContext'
import { useI18n } from '../../lib/i18n'
import { supabase } from '../../lib/supabaseClient'
import { useTheme } from '../../lib/theme'
import { Badge } from '../ui/Badge'

const NAV_GROUPS = [
  {
    groupKey: 'groupOverview',
    items: [
      { to: '/admin', labelKey: 'dashboard', icon: LayoutDashboard, perm: 'dashboard.read', end: true },
      { to: '/admin/notifications', labelKey: 'notifications', icon: Activity, perm: null },
    ],
  },
  {
    groupKey: 'groupCatalogue',
    items: [
      { to: '/admin/products', labelKey: 'products', icon: Package, perm: 'products.read' },
      { to: '/admin/brands', labelKey: 'brands', icon: Award, perm: 'brands.read' },
      { to: '/admin/categories', labelKey: 'categories', icon: FolderTree, perm: 'categories.read' },
      { to: '/admin/suppliers', labelKey: 'suppliers', icon: Warehouse, perm: 'suppliers.read' },
      { to: '/admin/inventory', labelKey: 'inventory', icon: Boxes, perm: 'inventory.read' },
    ],
  },
  {
    groupKey: 'groupCommerce',
    items: [
      { to: '/admin/orders', labelKey: 'orders', icon: ShoppingBag, perm: 'orders.read' },
      { to: '/admin/payments', labelKey: 'payments', icon: CreditCard, perm: 'orders.read' },
      { to: '/admin/customers', labelKey: 'customers', icon: Users, perm: 'customers.read' },
      { to: '/admin/coupons', labelKey: 'coupons', icon: Tag, perm: 'coupons.read' },
      { to: '/admin/taxes', labelKey: 'taxes', icon: ReceiptIndianRupee, perm: 'taxes.read' },
    ],
  },
  {
    groupKey: 'groupAdmin',
    items: [
      { to: '/admin/banners', labelKey: 'banners', icon: ImageIcon, perm: 'banners.read' },
      { to: '/admin/shipping', labelKey: 'shipping', icon: Truck, perm: 'shipping.read' },
      { to: '/admin/staff', labelKey: 'staff', icon: Shield, perm: 'staff.manage' },
      { to: '/admin/settings', labelKey: 'settings', icon: Settings, perm: 'settings.read' },
    ],
  },
]

const ROUTE_LABELS = {
  '/admin': 'dashboard',
  '/admin/products': 'products',
  '/admin/brands': 'brands',
  '/admin/categories': 'categories',
  '/admin/suppliers': 'suppliers',
  '/admin/inventory': 'inventory',
  '/admin/orders': 'orders',
  '/admin/payments': 'payments',
  '/admin/customers': 'customers',
  '/admin/coupons': 'coupons',
  '/admin/taxes': 'taxes',
  '/admin/banners': 'banners',
  '/admin/shipping': 'shipping',
  '/admin/staff': 'staff',
  '/admin/settings': 'settings',
  '/admin/notifications': 'notifications',
}

export function AdminLayout() {
  const { user, staff, profile, hasPermission, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { language, setLanguage, t } = useI18n()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!supabase || !staff?.is_active) return
    let active = true
    supabase
      .from('admin_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false)
      .then(({ count }) => {
        if (active && typeof count === 'number') setUnreadCount(count)
      })
    return () => {
      active = false
    }
  }, [staff, location.pathname])

  useEffect(() => {
    if (!sidebarOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen])

  const roleName = staff?.staff_roles?.display_name || staff?.role_code || 'Staff'
  const currentTitleKey = ROUTE_LABELS[location.pathname] || 'dashboard'
  const initials = (profile?.full_name || user?.email || 'BZ')
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  const renderNav = (onSelect) => (
    <nav aria-label="Admin navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter((item) => !item.perm || hasPermission(item.perm))
        if (visibleItems.length === 0) return null
        return (
          <div key={group.groupKey}>
            <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              {t(group.groupKey)}
            </p>
            <div className="space-y-1">
              {visibleItems.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onSelect}
                    className={({ isActive }) =>
                      [
                        'group relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13.5px] transition-all duration-200',
                        isActive
                          ? 'bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)]'
                          : 'font-medium text-[var(--color-text-secondary)] hover:translate-x-1 hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-text-primary)]',
                      ].join(' ')
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-[17px] w-[17px] shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                            isActive
                              ? 'text-white'
                              : 'text-[var(--color-text-muted)] group-hover:text-[var(--color-brand-primary)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{t(item.labelKey)}</span>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="ml-auto h-1.5 w-1.5 rounded-full bg-white/90"
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </div>
        )
      })}
    </nav>
  )

  return (
    <div className="buyzen-aurora-shell flex min-h-screen text-[var(--color-text-primary)]">
      {/* Ambient Drifting Aurora Orbs */}
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-1" />
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-2" />

      {/* Desktop Floating Glass Dock Sidebar */}
      <aside className="sticky top-3.5 m-3.5 hidden h-[calc(100vh-1.75rem)] w-68 shrink-0 flex-col rounded-[26px] border border-[var(--color-border)] bg-[var(--color-sidebar)] shadow-[var(--shadow-card)] backdrop-blur-xl lg:flex">
        <div className="flex h-[70px] items-center justify-between border-b border-[var(--color-border)] px-4">
          <Link
            to="/admin"
            className="inline-flex items-center rounded-2xl bg-white px-2.5 py-1.5 shadow-xs transition-transform duration-200 hover:scale-[1.02]"
          >
            <img
              src="/brand/buyzen-logo.png"
              alt="BUYZEN"
              className="h-7 w-auto object-contain"
            />
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            OS
          </span>
        </div>

        {renderNav()}

        <div className="border-t border-[var(--color-border)] p-3">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/75 p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] text-xs font-extrabold text-white shadow-xs">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                  {profile?.full_name || user?.email}
                </p>
                <p className="truncate text-[11px] text-[var(--color-text-muted)]">{roleName}</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-2 border-t border-[var(--color-border)] pt-2 text-[11px] font-medium text-[var(--color-text-secondary)]">
              <span className="buyzen-live-dot" aria-hidden="true" />
              <span>Supabase Live · RLS Active</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Floating Glass Drawer */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
        >
          <div
            className="buyzen-backdrop-enter fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="buyzen-drawer-enter fixed inset-y-3 left-3 flex w-72 max-w-[86vw] flex-col rounded-[26px] border border-[var(--color-border)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--color-border)] px-4">
              <div className="rounded-xl bg-white px-2.5 py-1 shadow-xs">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto" />
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--color-text-secondary)] transition-all hover:bg-[var(--color-surface-subtle)] active:scale-90"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderNav(() => setSidebarOpen(false))}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Floating Frosted Capsule Topbar */}
        <header className="sticky top-3.5 z-30 mx-3.5 mt-3.5 flex h-15 items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 shadow-[var(--shadow-card)] backdrop-blur-xl transition-all sm:px-5 lg:ml-0">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/80 text-[var(--color-text-primary)] transition-all hover:border-[var(--color-brand-primary)] active:scale-90 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden text-xs font-medium text-[var(--color-text-muted)] sm:inline">
                BUYZEN
              </span>
              <span className="hidden text-xs text-[var(--color-border-strong)] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate text-sm font-extrabold tracking-tight text-[var(--color-text-primary)]">
                {t(currentTitleKey)}
              </span>
            </div>

            <Badge tone="brand" dot className="hidden md:inline-flex">
              {roleName}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/staff"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] transition-all hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] xl:inline-flex"
            >
              Staff Portal ↗
            </Link>
            <Link
              to="/"
              className="hidden h-9 items-center gap-1.5 rounded-xl border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] px-3 text-xs font-semibold text-[var(--color-brand-primary)] transition-all hover:bg-[var(--color-brand-primary)] hover:text-white md:inline-flex"
            >
              Storefront ↗
            </Link>

            <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/75 px-2.5 text-xs font-medium text-[var(--color-text-primary)] transition-all hover:border-[var(--color-border-strong)]">
              <Globe className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" aria-hidden="true" />
              <span className="sr-only">Language</span>
              <select
                aria-label="Select admin language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="cursor-pointer bg-transparent text-xs font-semibold focus:outline-none"
              >
                <option value="en">EN</option>
                <option value="hi">हिंदी</option>
              </select>
            </label>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="group inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/75 text-[var(--color-text-secondary)] transition-all duration-200 hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] active:scale-90"
            >
              {theme === 'light' ? (
                <Moon
                  className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12"
                  aria-hidden="true"
                />
              ) : (
                <Sun
                  className="h-4 w-4 text-amber-400 transition-transform duration-300 group-hover:rotate-45"
                  aria-hidden="true"
                />
              )}
            </button>

            <Link
              to="/admin/notifications"
              aria-label={`Notifications, ${unreadCount} unread`}
              className="group relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/75 text-[var(--color-text-secondary)] transition-all hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] active:scale-90"
            >
              <Bell
                className="h-4 w-4 transition-transform duration-200 group-hover:rotate-12"
                aria-hidden="true"
              />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 animate-bounce items-center justify-center rounded-full bg-[var(--color-danger)] px-1 text-[10px] font-bold text-white shadow-xs">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={signOut}
              aria-label={t('signOut')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]/75 px-3 text-xs font-semibold text-[var(--color-text-secondary)] transition-all hover:border-[var(--color-danger)]/40 hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)] active:scale-95"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('signOut')}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[var(--container-max)] flex-1 p-4 sm:p-6 lg:pl-3">
          <div key={location.pathname} className="buyzen-page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
