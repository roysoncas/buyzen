import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Award,
  Bell,
  Boxes,
  FolderTree,
  Image as ImageIcon,
  Package,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card, StatCard } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { formatDateTime, formatINR } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'

const ORDER_STATUS_TONE = {
  pending: 'warning',
  confirmed: 'brand',
  processing: 'brand',
  packed: 'brand',
  shipped: 'brand',
  delivered: 'success',
  cancelled: 'danger',
  return_requested: 'warning',
  returned: 'neutral',
  refund_pending: 'warning',
  refunded: 'neutral',
}

export function DashboardPage() {
  const [stats, setStats] = useState(null)
  const [recentOrders, setRecentOrders] = useState([])
  const [recentMovements, setRecentMovements] = useState([])
  const [recentActivities, setRecentActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadDashboard = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [statsRes, ordersRes, movementsRes, logsRes] = await Promise.all([
        supabase.rpc('admin_get_dashboard_stats'),
        supabase
          .from('orders')
          .select('id, order_number, order_status, payment_status, grand_total, placed_at')
          .order('placed_at', { ascending: false })
          .limit(6),
        supabase
          .from('stock_movements')
          .select('id, movement_type, quantity_delta, stock_after, reason, created_at, products(name, sku)')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('activity_logs')
          .select('id, action, entity_type, entity_id, created_at')
          .order('created_at', { ascending: false })
          .limit(8),
      ])

      if (statsRes.error) throw statsRes.error
      setStats(statsRes.data || {})
      setRecentOrders(ordersRes.data || [])
      setRecentMovements(movementsRes.data || [])
      setRecentActivities(logsRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Unable to load dashboard statistics.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const statusBreakdown = Object.entries(stats?.orders_by_status || {})
  const totalProd = Number(stats?.total_products ?? 0)
  const lowProd = Number(stats?.low_stock_products ?? 0)
  const outProd = Number(stats?.out_of_stock_products ?? 0)
  const healthyProd = Math.max(0, totalProd - lowProd - outProd)
  const healthyPct = totalProd > 0 ? Math.round((healthyProd / totalProd) * 100) : 0
  const lowPct = totalProd > 0 ? Math.round((lowProd / totalProd) * 100) : 0
  const outPct = totalProd > 0 ? Math.max(0, 100 - healthyPct - lowPct) : 0

  return (
    <div className="space-y-6">
      {error && <ErrorState description={error} onRetry={loadDashboard} />}

      {loading && !stats ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Skeleton className="h-64 lg:col-span-7" />
          <div className="grid grid-cols-2 gap-4 lg:col-span-5">
            <Skeleton className="h-30" />
            <Skeleton className="h-30" />
            <Skeleton className="h-30" />
            <Skeleton className="h-30" />
          </div>
        </div>
      ) : (
        <>
          {/* ASYMMETRIC KINETIC BENTO TOP SECTION */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Wide Architectural Command Hero (7 cols) */}
            <div className="lg:col-span-7">
              <div className="buyzen-hero-blueprint buyzen-corners relative flex h-full flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-hero-border)] p-6 text-[var(--color-hero-ink)] sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="font-mono-tech inline-flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-brand-soft-border)] bg-[var(--color-hero-accent-soft)] px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.08em] text-[var(--color-hero-accent-text)] uppercase">
                    <span className="buyzen-live-dot" aria-hidden="true" />
                    BUYZEN Command Center
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={loadDashboard}
                    loading={loading}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Sync
                  </Button>
                </div>

                <div className="mt-6">
                  <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.12em] text-[var(--color-hero-ink-muted)] uppercase">
                    Paid Sales Revenue (INR)
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                    <h1 className="font-display tabular-nums text-4xl font-bold tracking-tight text-[var(--color-hero-ink)] sm:text-5xl">
                      {formatINR(stats?.paid_sales_inr ?? 0)}
                    </h1>
                    <span className="font-mono-tech rounded-[var(--radius-sm)] bg-[#B8FF2C] px-2 py-0.5 text-[10.5px] font-bold text-[#0B0F17] uppercase">
                      {stats?.paid_orders_count ?? 0} paid orders
                    </span>
                  </div>
                  <p className="mt-2 max-w-lg text-xs leading-relaxed text-[var(--color-hero-ink-muted)]">
                    Unpaid, cancelled, and refunded orders are excluded automatically by PostgreSQL.
                  </p>
                </div>

                {/* Live Stock Health Bar */}
                <div className="mt-6 rounded-[var(--radius-md)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tech text-[10.5px] font-semibold tracking-[0.06em] text-[var(--color-hero-ink)] uppercase">
                      Inventory Health ({totalProd} Products)
                    </span>
                    <div className="font-mono-tech flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--color-hero-ink-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[var(--color-success)]" />
                        Healthy: {healthyProd}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#FF6B2C]" />
                        Low: {lowProd}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[var(--color-danger)]" />
                        Out: {outProd}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-[2px] bg-[var(--color-hero-border)]">
                    {totalProd > 0 && (
                      <>
                        <div
                          className="h-full bg-[#B8FF2C] transition-all duration-500"
                          style={{ width: `${healthyPct}%` }}
                        />
                        <div
                          className="h-full bg-[#FF6B2C] transition-all duration-500"
                          style={{ width: `${lowPct}%` }}
                        />
                        <div
                          className="h-full bg-[#FF4D6D] transition-all duration-500"
                          style={{ width: `${outPct}%` }}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Quick-Action Dock */}
                <div className="mt-5 flex flex-wrap gap-2">
                  {[
                    { to: '/admin/products', label: 'Products', icon: Package },
                    { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
                    { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
                    { to: '/admin/banners', label: 'Banners', icon: ImageIcon },
                  ].map((item) => {
                    const Icon = item.icon
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="group inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] px-3 py-1.5 text-xs font-semibold text-[var(--color-hero-ink)] transition-colors hover:border-[#B8FF2C] hover:bg-[#B8FF2C] hover:text-[#0B0F17]"
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.label}
                        <ArrowUpRight className="h-3 w-3 opacity-70" />
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Right 2x2 Tactile Spotlight Bento Tiles (5 cols) */}
            <div className="buyzen-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
              <StatCard
                label="Products"
                value={totalProd}
                hint={`${stats?.active_products ?? 0} active · ${stats?.archived_products ?? 0} archived`}
                icon={Package}
                tone="brand"
              />
              <StatCard
                label="Stock Alerts"
                value={`${lowProd} / ${outProd}`}
                hint="Low stock / Out of stock"
                icon={AlertTriangle}
                tone={outProd > 0 ? 'danger' : lowProd > 0 ? 'warning' : 'success'}
              />
              <StatCard
                label="Brands & Cats"
                value={`${stats?.total_brands ?? 0} / ${stats?.total_categories ?? 0}`}
                hint={`${stats?.active_brands ?? 0} active brands`}
                icon={FolderTree}
                tone="neutral"
              />
              <StatCard
                label="Orders & Users"
                value={`${stats?.total_orders ?? 0} / ${stats?.total_customers ?? 0}`}
                hint="Orders / Customer profiles"
                icon={Users}
                tone="brand"
              />
            </div>
          </div>

          {/* SECONDARY BENTO STRIP */}
          <div className="buyzen-stagger grid gap-4 md:grid-cols-3">
            <StatCard
              label="Active Coupons"
              value={stats?.active_coupons ?? 0}
              hint="Enabled promotional codes"
              icon={Award}
              tone="brand"
            />
            <StatCard
              label="Unread Alerts"
              value={stats?.unread_notifications ?? 0}
              hint="Low stock, orders & system alerts"
              icon={Bell}
              tone={(stats?.unread_notifications ?? 0) > 0 ? 'warning' : 'success'}
            />
            <Card hover className="flex flex-col justify-between p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
                  Orders by Status
                </span>
                <Link
                  to="/admin/orders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-brand-primary)] hover:underline"
                >
                  Open
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-3">
                {statusBreakdown.length === 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    No orders recorded yet. Breakdown appears here live once checkout launches.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {statusBreakdown.map(([status, count]) => (
                      <Badge key={status} dot tone={ORDER_STATUS_TONE[status] || 'neutral'}>
                        {status.replace(/_/g, ' ')}: {count}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* LIVE ACTIVITY BENTO ROW */}
          <div className="buyzen-stagger grid gap-5 lg:grid-cols-3">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                  <ShoppingBag className="h-4 w-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  Recent Orders
                </h2>
                <Link
                  to="/admin/orders"
                  className="text-xs font-semibold text-[var(--color-brand-primary)] hover:opacity-80"
                >
                  View all
                </Link>
              </div>
              {recentOrders.length === 0 ? (
                <EmptyState
                  title="No orders yet"
                  description="Customer orders will stream here automatically once checkout is launched."
                />
              ) : (
                <ul className="divide-y divide-[var(--color-border)]/70 text-xs">
                  {recentOrders.map((order) => (
                    <li
                      key={order.id}
                      className="flex items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--color-text-primary)]">
                          {order.order_number}
                        </p>
                        <p className="mt-0.5 text-[var(--color-text-muted)]">
                          {formatDateTime(order.placed_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="tabular-nums font-bold text-[var(--color-text-primary)]">
                          {formatINR(order.grand_total)}
                        </p>
                        <Badge
                          dot
                          tone={ORDER_STATUS_TONE[order.order_status] || 'neutral'}
                          className="mt-1"
                        >
                          {order.order_status}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                  <Boxes className="h-4 w-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  Inventory Movements
                </h2>
                <Link
                  to="/admin/inventory"
                  className="text-xs font-semibold text-[var(--color-brand-primary)] hover:opacity-80"
                >
                  Inventory
                </Link>
              </div>
              {recentMovements.length === 0 ? (
                <EmptyState
                  title="No stock movements yet"
                  description="Atomic stock additions, deductions, and damaged adjustments are logged here."
                />
              ) : (
                <ul className="divide-y divide-[var(--color-border)]/70 text-xs">
                  {recentMovements.map((mov) => (
                    <li
                      key={mov.id}
                      className="flex items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--color-text-primary)]">
                          {mov.products?.name || 'Product'}
                        </p>
                        <p className="mt-0.5 truncate text-[var(--color-text-muted)]">{mov.reason}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge tone={mov.quantity_delta > 0 ? 'success' : 'danger'}>
                          {mov.quantity_delta > 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}
                        </Badge>
                        <p className="tabular-nums mt-1 text-[11px] text-[var(--color-text-muted)]">
                          Bal: {mov.stock_after}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                  <Sparkles className="h-4 w-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
                  Admin Activity Feed
                </h2>
                <Link
                  to="/admin/notifications"
                  className="text-xs font-semibold text-[var(--color-brand-primary)] hover:opacity-80"
                >
                  Audit log
                </Link>
              </div>
              {recentActivities.length === 0 ? (
                <EmptyState
                  title="No activity logged yet"
                  description="Every create, update, archive, and stock adjustment is audited here."
                />
              ) : (
                <ul className="divide-y divide-[var(--color-border)]/70 text-xs">
                  {recentActivities.map((log) => (
                    <li
                      key={log.id}
                      className="group flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)] transition-transform duration-200 group-hover:scale-110">
                        <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[var(--color-text-primary)]">
                          {log.action}
                        </p>
                        <p className="mt-0.5 truncate text-[var(--color-text-muted)]">
                          {log.entity_type} · {formatDateTime(log.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
