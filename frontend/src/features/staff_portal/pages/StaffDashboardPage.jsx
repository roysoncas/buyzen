import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
  CheckSquare,
  Clock,
  Headphones,
  Package,
  ReceiptIndianRupee,
  ShoppingBag,
  Truck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card, StatCard } from '../../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../../components/ui/FeedbackStates'
import { formatDate, formatDateTime, formatINR } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { fetchStaffDashboardSummary } from '../services/staffService'

export function StaffDashboardPage() {
  const { user, staff, profile, hasPermission } = useAuth()

  const [summary, setSummary] = useState(null)
  const [tasks, setTasks] = useState([])
  const [notifications, setNotifications] = useState([])
  const [activities, setActivities] = useState([])
  const [roleWidgetData, setRoleWidgetData] = useState({
    orders: [],
    lowStock: [],
    changeReqs: [],
    shipments: [],
    tickets: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadDashboard = useCallback(async () => {
    if (!supabase || !user?.id) return
    setLoading(true)
    setError(null)
    try {
      const [sumRes, taskRes, notifRes, actRes] = await Promise.all([
        fetchStaffDashboardSummary(30).catch(() => null),
        supabase
          .from('staff_tasks')
          .select('*')
          .eq('assigned_to', user.id)
          .in('status', ['pending', 'in_progress'])
          .order('due_at', { ascending: true, nullsFirst: false })
          .limit(6),
        supabase
          .from('staff_notifications')
          .select('*')
          .eq('recipient_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('activity_logs')
          .select('id, action, entity_type, entity_id, created_at')
          .eq('actor_id', user.id)
          .order('created_at', { ascending: false })
          .limit(6),
      ])

      const widgetPromises = {
        orders: hasPermission('orders.read')
          ? supabase
              .from('orders')
              .select('id, order_number, order_status, payment_status, grand_total, placed_at')
              .in('order_status', ['pending', 'confirmed', 'processing', 'packed', 'return_requested'])
              .order('placed_at', { ascending: false })
              .limit(6)
          : Promise.resolve({ data: [] }),
        lowStock: hasPermission('inventory.read')
          ? supabase
              .from('products')
              .select('id, sku, name, stock_quantity, low_stock_threshold')
              .is('archived_at', null)
              .lte('stock_quantity', 5)
              .order('stock_quantity', { ascending: true })
              .limit(5)
          : Promise.resolve({ data: [] }),
        changeReqs: hasPermission('products.read')
          ? supabase
              .from('product_change_requests')
              .select('id, status, reason, created_at, products(name, sku)')
              .eq('requested_by', user.id)
              .order('created_at', { ascending: false })
              .limit(4)
          : Promise.resolve({ data: [] }),
        shipments:
          hasPermission('delivery.view') || hasPermission('shipping.read')
            ? supabase
                .from('shipment_records')
                .select('id, dispatch_status, courier_name, tracking_ref, updated_at, orders(order_number)')
                .order('updated_at', { ascending: false })
                .limit(5)
            : Promise.resolve({ data: [] }),
        tickets:
          hasPermission('support.view') || hasPermission('support.manage')
            ? supabase
                .from('support_tickets')
                .select('id, ticket_number, subject, priority, status, created_at')
                .in('status', ['open', 'in_progress', 'waiting_customer'])
                .order('created_at', { ascending: false })
                .limit(5)
            : Promise.resolve({ data: [] }),
      }

      const [ordW, lowW, chgW, shipW, tktW] = await Promise.all([
        widgetPromises.orders,
        widgetPromises.lowStock,
        widgetPromises.changeReqs,
        widgetPromises.shipments,
        widgetPromises.tickets,
      ])

      setSummary(sumRes)
      setTasks(taskRes.error ? [] : taskRes.data || [])
      setNotifications(notifRes.error ? [] : notifRes.data || [])
      setActivities(actRes.error ? [] : actRes.data || [])
      setRoleWidgetData({
        orders: ordW.data || [],
        lowStock: lowW.data || [],
        changeReqs: chgW.data || [],
        shipments: shipW.data || [],
        tickets: tktW.data || [],
      })
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load staff dashboard.'))
    } finally {
      setLoading(false)
    }
  }, [user?.id, hasPermission])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const roleCode = staff?.role_code
  const roleDisplay = staff?.staff_roles?.display_name || roleCode || 'Staff Member'

  return (
    <div className="space-y-6">
      {error && <ErrorState description={error} onRetry={loadDashboard} />}

      {/* Welcome Bento Header */}
      <div className="buyzen-border-beam">
        <div className="buyzen-bento-hero flex flex-col justify-between gap-5 rounded-[22.5px] p-6 text-white sm:flex-row sm:items-center sm:p-7">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wider text-sky-200 uppercase">
              <span className="buyzen-live-dot" aria-hidden="true" />
              {roleDisplay}
              {staff?.department ? ` · ${staff.department}` : ''}
            </div>
            <h1 className="buyzen-gradient-text mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {profile?.full_name || user?.email}
            </h1>
            <p className="mt-1 text-xs text-slate-200 sm:text-sm">
              Your operational queue, assigned tasks, and work history are filtered strictly by your
              active PostgreSQL permissions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/staff/tasks">
              <Button variant="secondary" size="sm" className="!border-transparent !bg-white !text-[#071326]">
                <CheckSquare className="h-4 w-4" />
                My Tasks
              </Button>
            </Link>
            <Link to="/staff/reports">
              <Button variant="secondary" size="sm" className="!border-white/25 !bg-white/10 !text-white hover:!bg-white/20">
                <Activity className="h-4 w-4" />
                Work Summary
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Personal Work KPIs */}
      {loading && !summary ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={Clock}
            label="Pending Tasks"
            value={summary?.tasks_pending ?? 0}
            hint={`${summary?.tasks_in_progress ?? 0} in progress · ${summary?.tasks_overdue ?? 0} overdue`}
          />
          <StatCard
            icon={CheckCircle2}
            label="Completed (30d)"
            value={summary?.tasks_completed ?? 0}
            hint={`Out of ${summary?.tasks_total ?? 0} assigned tasks`}
          />
          <StatCard
            icon={Bell}
            label="Unread Alerts"
            value={summary?.unread_notifications ?? 0}
            hint="Targeted to your account"
          />
          <StatCard
            icon={Activity}
            label="Recorded Actions (30d)"
            value={summary?.my_activity_count ?? 0}
            hint={`${summary?.orders_updated_by_me ?? 0} order updates · ${summary?.inventory_adjustments_by_me ?? 0} stock`}
          />
        </div>
      )}

      {/* Role-Specific Permitted Operational Focus */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Primary Role Queue */}
        <Card className="p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">
              {roleCode === 'delivery_manager'
                ? 'Dispatch & Shipment Queue'
                : roleCode === 'customer_support'
                  ? 'Open Customer Support Cases'
                  : roleCode === 'product_manager'
                    ? 'Low Stock & Product Review Queue'
                    : roleCode === 'accountant'
                      ? 'Permitted Financial Order Overview'
                      : 'Active Operational Queue'}
            </h2>
            {hasPermission('orders.read') && (
              <Link
                to={roleCode === 'delivery_manager' ? '/staff/delivery' : roleCode === 'customer_support' ? '/staff/support' : '/staff/orders'}
                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-brand-primary)] hover:underline"
              >
                Open workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {roleCode === 'customer_support' || (hasPermission('support.view') && !hasPermission('orders.update')) ? (
            roleWidgetData.tickets.length === 0 ? (
              <EmptyState title="No open support cases" description="New customer support requests will appear here automatically." />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {roleWidgetData.tickets.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{t.subject}</p>
                      <p className="font-mono text-xs text-[var(--color-text-muted)]">
                        {t.ticket_number} · {formatDateTime(t.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge tone={t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'neutral'}>
                        {t.priority}
                      </Badge>
                      <Badge tone="brand">{t.status.replace(/_/g, ' ')}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : roleCode === 'product_manager' ? (
            <div className="space-y-4">
              {roleWidgetData.lowStock.length === 0 ? (
                <p className="text-sm text-[var(--color-text-secondary)]">No products currently at or below 5 units.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] text-sm">
                  {roleWidgetData.lowStock.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0">
                      <div className="min-w-0">
                        <p className="truncate font-bold">{p.name}</p>
                        <p className="font-mono text-xs text-[var(--color-text-muted)]">{p.sku}</p>
                      </div>
                      <Badge tone={p.stock_quantity === 0 ? 'danger' : 'warning'}>
                        {p.stock_quantity} left
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              {roleWidgetData.changeReqs.length > 0 && (
                <div className="border-t border-[var(--color-border)] pt-3">
                  <p className="mb-2 text-xs font-bold uppercase text-[var(--color-text-muted)]">
                    My Recent Change Requests
                  </p>
                  {roleWidgetData.changeReqs.map((cr) => (
                    <div key={cr.id} className="flex items-center justify-between py-1 text-xs">
                      <span>{cr.products?.name || 'Product'}</span>
                      <Badge tone={cr.status === 'approved' ? 'success' : cr.status === 'rejected' ? 'danger' : 'warning'}>
                        {cr.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : roleCode === 'delivery_manager' ? (
            <div className="space-y-3">
              {roleWidgetData.orders.filter((o) => ['packed', 'shipped'].includes(o.order_status)).length === 0 &&
              roleWidgetData.shipments.length === 0 ? (
                <EmptyState title="No pending dispatches" description="Packed orders ready for dispatch and active shipments appear here." />
              ) : (
                <ul className="divide-y divide-[var(--color-border)] text-sm">
                  {roleWidgetData.orders
                    .filter((o) => ['packed', 'shipped', 'confirmed', 'processing'].includes(o.order_status))
                    .map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                        <div>
                          <p className="font-mono font-bold">{o.order_number}</p>
                          <p className="text-xs text-[var(--color-text-muted)]">Placed {formatDateTime(o.placed_at)}</p>
                        </div>
                        <Badge tone="brand">{o.order_status.replace(/_/g, ' ')}</Badge>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          ) : hasPermission('orders.read') ? (
            roleWidgetData.orders.length === 0 ? (
              <EmptyState title="No orders awaiting action" description="Pending, confirmed, or processing orders will appear here." />
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-sm">
                {roleWidgetData.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                    <div>
                      <p className="font-mono font-bold">{o.order_number}</p>
                      <p className="text-xs text-[var(--color-text-muted)]">{formatDateTime(o.placed_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {(hasPermission('finance.view') || hasPermission('orders.read')) && (
                        <span className="tabular-nums text-xs font-bold">{formatINR(o.grand_total)}</span>
                      )}
                      <Badge tone="brand">{o.order_status.replace(/_/g, ' ')}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <EmptyState
              title="Use your assigned Tasks workspace"
              description="Your current role focuses on assigned operational tasks and profile updates."
            />
          )}
        </Card>

        {/* Right: My Assigned Tasks */}
        <Card className="p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold">Today&apos;s Assigned Tasks</h2>
            <Link to="/staff/tasks" className="text-xs font-bold text-[var(--color-brand-primary)] hover:underline">
              View all →
            </Link>
          </div>
          {tasks.length === 0 ? (
            <EmptyState
              title="No pending tasks"
              description="Tasks assigned to you by an administrator will appear here."
            />
          ) : (
            <ul className="space-y-3">
              {tasks.map((t) => (
                <li
                  key={t.id}
                  className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold">{t.title}</p>
                    <Badge tone={t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'brand'}>
                      {t.priority}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                    <span className="uppercase">{t.module}</span>
                    <span>·</span>
                    <span>Status: {t.status.replace(/_/g, ' ')}</span>
                    {t.due_at && (
                      <>
                        <span>·</span>
                        <span>Due {formatDate(t.due_at)}</span>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Notifications & Recent Permitted Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold">Recent Notifications</h2>
            <Link to="/staff/notifications" className="text-xs font-bold text-[var(--color-brand-primary)] hover:underline">
              All notifications →
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-xs">
              {notifications.map((n) => (
                <li key={n.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
                  <div>
                    <p className={n.is_read ? 'font-medium' : 'font-bold text-[var(--color-text-primary)]'}>
                      {n.title}
                    </p>
                    <p className="text-[var(--color-text-muted)]">{n.message}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--color-text-muted)]">
                    {formatDateTime(n.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-extrabold">My Recent Activity</h2>
            <Link to="/staff/reports" className="text-xs font-bold text-[var(--color-brand-primary)] hover:underline">
              Full history →
            </Link>
          </div>
          {activities.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">No recorded activity events yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-xs">
              {activities.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{a.action}</Badge>
                    <span className="font-mono text-[var(--color-text-secondary)]">{a.entity_type}</span>
                  </div>
                  <span className="text-[10px] text-[var(--color-text-muted)]">
                    {formatDateTime(a.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Quick Workspace Shortcut Strip (only permitted workspaces) */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-xs font-bold text-[var(--color-text-muted)] uppercase">
            Quick Access:
          </span>
          {hasPermission('orders.read') && (
            <Link to="/staff/orders"><Button variant="secondary" size="sm"><ShoppingBag className="h-3.5 w-3.5" />Orders</Button></Link>
          )}
          {hasPermission('products.read') && (
            <Link to="/staff/products"><Button variant="secondary" size="sm"><Package className="h-3.5 w-3.5" />Products</Button></Link>
          )}
          {hasPermission('inventory.read') && (
            <Link to="/staff/inventory"><Button variant="secondary" size="sm"><Boxes className="h-3.5 w-3.5" />Inventory</Button></Link>
          )}
          {(hasPermission('delivery.view') || hasPermission('delivery.update')) && (
            <Link to="/staff/delivery"><Button variant="secondary" size="sm"><Truck className="h-3.5 w-3.5" />Delivery</Button></Link>
          )}
          {(hasPermission('support.view') || hasPermission('support.manage')) && (
            <Link to="/staff/support"><Button variant="secondary" size="sm"><Headphones className="h-3.5 w-3.5" />Support</Button></Link>
          )}
          {(hasPermission('finance.view') || hasPermission('reports.view')) && (
            <Link to="/staff/finance"><Button variant="secondary" size="sm"><ReceiptIndianRupee className="h-3.5 w-3.5" />Finance</Button></Link>
          )}
          {hasPermission('inventory.read') && roleWidgetData.lowStock.length > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              {roleWidgetData.lowStock.length} low-stock alerts
            </span>
          )}
        </div>
      </Card>
    </div>
  )
}
