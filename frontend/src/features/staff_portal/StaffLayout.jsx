import { useEffect, useState } from 'react'
import {
  Activity,
  Bell,
  Boxes,
  CheckSquare,
  Globe,
  Headphones,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  ReceiptIndianRupee,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Truck,
  User,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { useI18n } from '../../lib/i18n'
import { supabase } from '../../lib/supabaseClient'
import { useTheme } from '../../lib/theme'
import { useAuth } from '../auth/AuthContext'

const STAFF_NAV = [
  {
    group: 'Workspace',
    items: [
      { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, perm: null, end: true },
      { to: '/staff/tasks', label: 'My Tasks', icon: CheckSquare, perm: null },
      { to: '/staff/notifications', label: 'Notifications', icon: Bell, perm: null },
    ],
  },
  {
    group: 'Operations',
    items: [
      { to: '/staff/orders', label: 'Orders', icon: ShoppingBag, perm: 'orders.read' },
      { to: '/staff/products', label: 'Products', icon: Package, perm: 'products.read' },
      { to: '/staff/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory.read' },
      {
        to: '/staff/delivery',
        label: 'Delivery & Dispatch',
        icon: Truck,
        anyPerms: ['delivery.view', 'delivery.update', 'delivery.dispatch', 'shipments.manage', 'shipping.update'],
      },
      {
        to: '/staff/support',
        label: 'Customer Support',
        icon: Headphones,
        anyPerms: ['support.view', 'support.manage', 'customers.read'],
      },
      {
        to: '/staff/finance',
        label: 'Finance & Reports',
        icon: ReceiptIndianRupee,
        anyPerms: ['finance.view', 'reports.view'],
      },
    ],
  },
  {
    group: 'Personal',
    items: [
      { to: '/staff/reports', label: 'Work History', icon: Activity, perm: null },
      { to: '/staff/profile', label: 'My Profile', icon: User, perm: null },
    ],
  },
]

const PAGE_TITLES = {
  '/staff': 'Staff Dashboard',
  '/staff/tasks': 'Assigned Tasks',
  '/staff/notifications': 'Notifications',
  '/staff/orders': 'Order Operations',
  '/staff/products': 'Product Operations',
  '/staff/inventory': 'Inventory Operations',
  '/staff/delivery': 'Delivery & Dispatch',
  '/staff/support': 'Customer Support Cases',
  '/staff/finance': 'Finance & Reports',
  '/staff/reports': 'My Work History & Summary',
  '/staff/profile': 'My Staff Profile',
}

export function StaffLayout() {
  const { user, staff, profile, isSuperAdmin, hasPermission, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { language, setLanguage } = useI18n()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!supabase || !user?.id) return
    let active = true
    supabase
      .from('staff_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', user.id)
      .eq('is_read', false)
      .then(({ count, error }) => {
        if (active && !error && typeof count === 'number') setUnreadCount(count)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user?.id, location.pathname])

  const roleName = staff?.staff_roles?.display_name || staff?.role_code || 'Staff'
  const pageTitle = PAGE_TITLES[location.pathname] || 'Staff Workspace'
  const initials = (profile?.full_name || user?.email || 'ST')
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  const checkAllowed = (item) => {
    if (item.perm && !hasPermission(item.perm)) return false
    if (item.anyPerms && !item.anyPerms.some((code) => hasPermission(code))) return false
    return true
  }

  const renderNav = (onSelect) => (
    <nav aria-label="Staff navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {STAFF_NAV.map((group) => {
        const visible = group.items.filter(checkAllowed)
        if (visible.length === 0) return null
        return (
          <div key={group.group}>
            <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              {group.group}
            </p>
            <div className="space-y-1">
              {visible.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onSelect}
                    className={({ isActive }) =>
                      [
                        'group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13.5px] transition-all duration-200',
                        isActive
                          ? 'bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.55)]'
                          : 'font-medium text-[var(--color-text-secondary)] hover:translate-x-1 hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-text-primary)]',
                      ].join(' ')
                    }
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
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
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-1" />
      <div aria-hidden="true" className="buyzen-aurora-orb buyzen-aurora-orb-2" />

      <aside className="sticky top-3.5 m-3.5 hidden h-[calc(100vh-1.75rem)] w-68 shrink-0 flex-col rounded-[26px] border border-[var(--color-border)] bg-[var(--color-sidebar)] shadow-[var(--shadow-card)] backdrop-blur-xl lg:flex">
        <div className="flex h-[70px] items-center justify-between border-b border-[var(--color-border)] px-4">
          <Link to="/staff" className="inline-flex items-center rounded-2xl bg-white px-2.5 py-1.5 shadow-xs">
            <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto object-contain" />
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            STAFF
          </span>
        </div>

        {renderNav()}

        <div className="border-t border-[var(--color-border)] p-3">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/75 p-3">
            <div className="flex items-center gap-2.5">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-9 w-9 rounded-xl object-cover" />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563eb] to-[#0ea5e9] text-xs font-extrabold text-white">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                  {profile?.full_name || user?.email}
                </p>
                <p className="truncate text-[11px] text-[var(--color-text-muted)]">{roleName}</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center gap-2 border-t border-[var(--color-border)] pt-2 text-[11px] font-medium text-[var(--color-text-secondary)]">
              <span className="buyzen-live-dot" aria-hidden="true" />
              <span>RLS Scoped Session</span>
            </div>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Staff menu">
          <div className="buyzen-backdrop-enter fixed inset-0 bg-slate-950/45 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <aside className="buyzen-drawer-enter fixed inset-y-3 left-3 flex w-72 max-w-[86vw] flex-col rounded-[26px] border border-[var(--color-border)] bg-[var(--color-surface-solid)] shadow-[var(--shadow-drawer)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--color-border)] px-4">
              <div className="rounded-xl bg-white px-2.5 py-1 shadow-xs">
                <img src="/brand/buyzen-logo.png" alt="BUYZEN" className="h-7 w-auto" />
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close staff menu"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--color-surface-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setSidebarOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-3.5 z-30 mx-3.5 mt-3.5 flex h-15 items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 shadow-[var(--shadow-card)] backdrop-blur-xl sm:px-5 lg:ml-0">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open staff menu"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate text-sm font-extrabold tracking-tight">{pageTitle}</span>
            <Badge tone="brand" dot className="hidden md:inline-flex">
              {roleName}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <Link
                to="/admin"
                className="hidden h-9 items-center gap-1.5 rounded-xl border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] px-3 text-xs font-semibold text-[var(--color-brand-primary)] md:inline-flex"
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Console
              </Link>
            )}

            <Link
              to="/"
              className="hidden h-9 items-center rounded-xl border border-[var(--color-border)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-brand-primary)] sm:inline-flex"
            >
              Storefront ↗
            </Link>

            <label className="inline-flex h-9 items-center gap-1 rounded-xl border border-[var(--color-border)] px-2.5 text-xs font-medium">
              <Globe className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" />
              <select
                aria-label="Select staff language"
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
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--color-border)]"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-400" />}
            </button>

            <Link
              to="/staff/notifications"
              aria-label={`Staff notifications, ${unreadCount} unread`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--color-border)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-danger)] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={signOut}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-3 text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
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
