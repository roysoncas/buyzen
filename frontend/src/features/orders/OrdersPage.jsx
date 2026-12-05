import { useCallback, useEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import {
  Checkbox,
  Field,
  Input,
  SearchInput,
  Select,
  Textarea,
} from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDateTime, formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const ALL_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'returned',
  'refund_pending',
  'refunded',
]

const NEXT_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['packed', 'cancelled'],
  packed: ['shipped'],
  shipped: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['returned'],
  returned: ['refund_pending'],
  refund_pending: ['refunded'],
  cancelled: [],
  refunded: [],
}

const STATUS_TONE = {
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

export function OrdersPage() {
  const { hasPermission, isSuperAdmin } = useAuth()
  const toast = useToast()
  const canUpdateOrders = hasPermission('orders.update') || hasPermission('shipping.update')

  const [orders, setOrders] = useState([])
  const [staffList, setStaffList] = useState([])
  const [assignedStaffId, setAssignedStaffId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [selectedOrder, setSelectedOrder] = useState(null)
  const [items, setItems] = useState([])
  const [history, setHistory] = useState([])
  const [paymentRecords, setPaymentRecords] = useState([])
  const [detailLoading, setDetailLoading] = useState(false)

  // Status update form
  const [nextStatus, setNextStatus] = useState('')
  const [reason, setReason] = useState('')
  const [trackingRef, setTrackingRef] = useState('')
  const [courierName, setCourierName] = useState('')
  const [useOverride, setUseOverride] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const loadOrders = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [ordRes, stfRes] = await Promise.all([
        supabase
          .from('orders')
          .select('*')
          .order('placed_at', { ascending: false }),
        supabase
          .from('staff_members')
          .select('user_id, role_code')
          .eq('is_active', true),
      ])
      if (ordRes.error) throw ordRes.error
      const rawOrders = ordRes.data || []
      const rawStaff = stfRes.error ? [] : stfRes.data || []
      const profileIds = Array.from(
        new Set([
          ...rawOrders.map((o) => o.customer_id).filter(Boolean),
          ...rawStaff.map((s) => s.user_id).filter(Boolean),
        ])
      )
      const profileById = new Map()
      if (profileIds.length > 0) {
        const { data: profData } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', profileIds)
        for (const p of profData || []) profileById.set(p.id, p)
      }
      setOrders(
        rawOrders.map((o) => ({
          ...o,
          user_profiles: profileById.get(o.customer_id) || null,
        }))
      )
      setStaffList(
        rawStaff.map((s) => ({
          ...s,
          user_profiles: profileById.get(s.user_id) || null,
        }))
      )
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load orders.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  const openOrderDetail = async (order) => {
    setSelectedOrder(order)
    setDetailLoading(true)
    setReason('')
    setAssignedStaffId(order.assigned_staff_id || '')
    setTrackingRef(order.manual_tracking_ref || '')
    setCourierName(order.courier_name || '')
    setUseOverride(false)
    const suggested = NEXT_TRANSITIONS[order.order_status]?.[0] || ''
    setNextStatus(suggested)

    try {
      const [itemsRes, histRes, payRes] = await Promise.all([
        supabase.from('order_items').select('*').eq('order_id', order.id).order('created_at'),
        supabase
          .from('order_status_history')
          .select('*')
          .eq('order_id', order.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('payment_records')
          .select('id, provider, provider_payment_id, payment_method, status, amount, created_at')
          .eq('order_id', order.id)
          .order('created_at', { ascending: false }),
      ])
      setItems(itemsRes.data || [])
      setHistory(histRes.data || [])
      setPaymentRecords(payRes.error ? [] : payRes.data || [])
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Failed to load order details.'))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleAssignStaff = async () => {
    if (!selectedOrder) return
    const nextStaff = assignedStaffId || null
    const { error: err } = await supabase
      .from('orders')
      .update({ assigned_staff_id: nextStaff })
      .eq('id', selectedOrder.id)
    if (err) {
      toast.error(formatSupabaseError(err, 'Could not assign staff to order.'))
      return
    }
    if (nextStaff) {
      await supabase.from('staff_notifications').insert({
        recipient_id: nextStaff,
        category: 'order_assigned',
        severity: 'info',
        title: `Order ${selectedOrder.order_number} assigned`,
        message: 'Assigned to you by Admin for processing/delivery.',
        entity_type: 'order',
        entity_id: selectedOrder.id,
      }).catch(() => {})
    }
    await logAdminActivity('order.staff_assigned', 'order', selectedOrder.id, null, { assigned_staff_id: nextStaff })
    toast.success('Order assignment updated.')
    await loadOrders()
  }

  const handleStatusUpdate = async (e) => {
    e.preventDefault()
    if (!selectedOrder || !nextStatus) {
      toast.error('Select a target order status.')
      return
    }
    if (reason.trim().length < 3) {
      toast.error('Please enter a reason (minimum 3 characters).')
      return
    }

    setUpdatingStatus(true)
    try {
      const { data: updated, error: err } = await supabase.rpc('admin_update_order_status', {
        p_order_id: selectedOrder.id,
        p_to_status: nextStatus,
        p_reason: reason.trim(),
        p_manual_tracking_ref: trackingRef.trim() || null,
        p_courier_name: courierName.trim() || null,
        p_override: Boolean(useOverride && isSuperAdmin),
      })
      if (err) throw err
      toast.success(`Order ${selectedOrder.order_number} updated to ${nextStatus}.`)
      await loadOrders()
      await openOrderDetail({ ...selectedOrder, ...updated })
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Status update rejected.'))
    } finally {
      setUpdatingStatus(false)
    }
  }

  const filtered = orders.filter((o) => {
    if (statusFilter !== 'all' && o.order_status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.user_profiles?.email || '').toLowerCase().includes(q) ||
      (o.user_profiles?.full_name || '').toLowerCase().includes(q) ||
      (o.manual_tracking_ref || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'order_number',
      label: 'Order',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-[var(--color-text-primary)]">{r.order_number}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.placed_at)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-[var(--color-text-primary)]">
            {r.user_profiles?.full_name || 'Customer'}
          </p>
          <p className="text-[var(--color-text-muted)]">{r.user_profiles?.email || r.customer_id}</p>
        </div>
      ),
    },
    {
      key: 'order_status',
      label: 'Order Status',
      render: (r) => (
        <Badge tone={STATUS_TONE[r.order_status] || 'neutral'}>
          {r.order_status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'payment_status',
      label: 'Payment',
      render: (r) => (
        <Badge tone={r.payment_status === 'paid' ? 'success' : 'neutral'}>
          {r.payment_status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'grand_total',
      label: 'Total (INR)',
      align: 'right',
      render: (r) => <span className="font-bold">{formatINR(r.grand_total)}</span>,
    },
    {
      key: 'actions',
      label: 'Details',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => openOrderDetail(r)}>
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          Inspect
        </Button>
      ),
    },
  ]

  const availableStatuses = selectedOrder
    ? useOverride && isSuperAdmin
      ? ALL_STATUSES.filter((s) => s !== selectedOrder.order_status)
      : NEXT_TRANSITIONS[selectedOrder.order_status] || []
    : []

  return (
    <div>
      <PageHeader
        title="Orders Management"
        subtitle="Inspect immutable order/price/address snapshots, Razorpay payment records, and audited order status updates."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search order #, customer, tracking…" />
        <Select
          aria-label="Filter by order status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-auto min-w-44"
        >
          <option value="all">All statuses ({orders.length})</option>
          {ALL_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st.replace(/_/g, ' ')}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadOrders}
        emptyTitle="No orders recorded yet"
        emptyDescription="Orders placed through future customer checkout will appear here with immutable product, price, tax, and address snapshots."
      />

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.order_number}` : ''}
        subtitle={
          selectedOrder
            ? `Placed ${formatDateTime(selectedOrder.placed_at)} · Payment: ${selectedOrder.payment_status}`
            : ''
        }
        size="xl"
      >
        {selectedOrder && (
          <div className="space-y-5">
            {/* Totals & Address Snapshots */}
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-3.5 text-xs">
                <p className="font-bold text-[var(--color-text-secondary)] uppercase">
                  Shipping Address Snapshot
                </p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-[var(--color-text-primary)]">
                  {JSON.stringify(selectedOrder.shipping_address_snapshot || {}, null, 2)}
                </pre>
              </Card>
              <Card className="p-3.5 text-xs">
                <p className="font-bold text-[var(--color-text-secondary)] uppercase">
                  Billing Address Snapshot
                </p>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-[var(--color-text-primary)]">
                  {JSON.stringify(selectedOrder.billing_address_snapshot || {}, null, 2)}
                </pre>
              </Card>
              <Card className="p-3.5 text-xs">
                <p className="font-bold text-[var(--color-text-secondary)] uppercase">Totals (INR)</p>
                <dl className="mt-2 space-y-1">
                  <div className="flex justify-between">
                    <dt>Subtotal</dt>
                    <dd>{formatINR(selectedOrder.subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Discount</dt>
                    <dd>-{formatINR(selectedOrder.discount_total)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Tax</dt>
                    <dd>{formatINR(selectedOrder.tax_total)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Shipping</dt>
                    <dd>{formatINR(selectedOrder.shipping_charge)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[var(--color-border)] pt-1 font-bold">
                    <dt>Grand Total</dt>
                    <dd>{formatINR(selectedOrder.grand_total)}</dd>
                  </div>
                  {paymentRecords[0] && (
                    <div className="mt-2 rounded-lg bg-[var(--color-surface-subtle)] p-2 text-[11px]">
                      <p className="font-bold">
                        {String(paymentRecords[0].provider || 'razorpay').toUpperCase()} ·{' '}
                        {String(paymentRecords[0].payment_method || 'razorpay').toUpperCase()}
                      </p>
                      {paymentRecords[0].provider_payment_id && (
                        <p className="truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                          {paymentRecords[0].provider_payment_id}
                        </p>
                      )}
                    </div>
                  )}
                </dl>
              </Card>
            </div>

            {/* Order Items Snapshot */}
            <Card className="p-4">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--color-text-secondary)] uppercase">
                Order Items Snapshot ({items.length})
              </h3>
              {detailLoading ? (
                <p className="text-xs text-[var(--color-text-muted)]">Loading items…</p>
              ) : items.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No line items recorded.</p>
              ) : (
                <div className="divide-y divide-[var(--color-border)] text-xs">
                  {items.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-bold text-[var(--color-text-primary)]">
                          {item.product_name_snapshot}
                        </p>
                        <p className="font-mono text-[var(--color-text-muted)]">
                          SKU: {item.sku_snapshot} · Qty: {item.quantity} × {formatINR(item.unit_price)}
                        </p>
                      </div>
                      <p className="font-bold">{formatINR(item.line_total)}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Assign Staff Member (Super Admin / orders.assign) */}
            {(isSuperAdmin || hasPermission('orders.assign')) && staffList.length > 0 && (
              <Card className="flex flex-wrap items-end gap-3 p-4">
                <div className="min-w-[220px] flex-1">
                  <Field label="Assign Order to Staff" htmlFor="ord-assign-stf">
                    <Select
                      id="ord-assign-stf"
                      value={assignedStaffId}
                      onChange={(e) => setAssignedStaffId(e.target.value)}
                    >
                      <option value="">Unassigned</option>
                      {staffList.map((s) => (
                        <option key={s.user_id} value={s.user_id}>
                          {s.user_profiles?.full_name || s.user_profiles?.email} ({s.role_code})
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Button variant="secondary" size="sm" onClick={handleAssignStaff}>
                  Save Assignment
                </Button>
              </Card>
            )}

            {/* Audited Status Update Form */}
            {canUpdateOrders && (
              <Card className="bg-[var(--color-surface-subtle)] p-4">
                <h3 className="mb-3 text-xs font-bold tracking-wide text-[var(--color-text-primary)] uppercase">
                  Update Order Status (Audited)
                </h3>
                <form onSubmit={handleStatusUpdate} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Next Status" htmlFor="ord-next" required>
                      <Select
                        id="ord-next"
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                      >
                        <option value="">Select next status</option>
                        {availableStatuses.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Courier Name (Manual)" htmlFor="ord-courier">
                      <Input
                        id="ord-courier"
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="Optional courier name"
                      />
                    </Field>
                    <Field label="Manual Tracking Reference" htmlFor="ord-track">
                      <Input
                        id="ord-track"
                        value={trackingRef}
                        onChange={(e) => setTrackingRef(e.target.value)}
                        placeholder="Optional AWB / reference"
                      />
                    </Field>
                  </div>

                  <Field label="Reason (Required for Status History)" htmlFor="ord-reason" required>
                    <Textarea
                      id="ord-reason"
                      rows={2}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Explain why this order status is changing"
                      required
                    />
                  </Field>

                  {isSuperAdmin && (
                    <Checkbox
                      id="ord-override"
                      label="Enable Super Admin transition override (audited in status history)"
                      checked={useOverride}
                      onChange={setUseOverride}
                    />
                  )}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={updatingStatus}
                      disabled={!nextStatus}
                    >
                      Record Status Update
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {/* Status History Timeline */}
            <Card className="p-4">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--color-text-secondary)] uppercase">
                Order Status History ({history.length})
              </h3>
              {history.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No status transitions logged yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] text-xs">
                  {history.map((h) => (
                    <li key={h.id} className="py-2">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {h.from_status || 'initial'} → {h.to_status}
                      </p>
                      <p className="text-[var(--color-text-secondary)]">{h.reason}</p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {formatDateTime(h.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  )
}
