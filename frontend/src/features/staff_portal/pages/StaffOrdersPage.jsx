import { useCallback, useEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Field, Input, SearchInput, Select, Textarea } from '../../../components/ui/FormFields'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../hooks/useToast'
import { formatDateTime, formatINR } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'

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

export function StaffOrdersPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canUpdateOrders = hasPermission('orders.update')
  const canUpdateDelivery = hasPermission('delivery.dispatch') || hasPermission('delivery.update') || hasPermission('shipping.update')

  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [assignedOnly, setAssignedOnly] = useState(false)

  const [selected, setSelected] = useState(null)
  const [items, setItems] = useState([])
  const [history, setHistory] = useState([])
  const [paymentRecords, setPaymentRecords] = useState([])
  const [nextStatus, setNextStatus] = useState('')
  const [reason, setReason] = useState('')
  const [trackingRef, setTrackingRef] = useState('')
  const [courierName, setCourierName] = useState('')
  const [updating, setUpdating] = useState(false)

  const loadOrders = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('orders')
        .select('*')
        .order('placed_at', { ascending: false })
      if (err) throw err
      const rawOrders = data || []
      const customerIds = Array.from(new Set(rawOrders.map((o) => o.customer_id).filter(Boolean)))
      const profileById = new Map()
      if (customerIds.length > 0) {
        const { data: profData } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', customerIds)
        for (const p of profData || []) profileById.set(p.id, p)
      }
      setOrders(
        rawOrders.map((o) => ({
          ...o,
          user_profiles: profileById.get(o.customer_id) || null,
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

  const openDetail = async (order) => {
    setSelected(order)
    setReason('')
    setTrackingRef(order.manual_tracking_ref || '')
    setCourierName(order.courier_name || '')
    const allowed = NEXT_TRANSITIONS[order.order_status] || []
    setNextStatus(allowed[0] || '')

    const [itemsRes, histRes, payRes] = await Promise.all([
      supabase.from('order_items').select('*').eq('order_id', order.id).order('created_at'),
      supabase.from('order_status_history').select('*').eq('order_id', order.id).order('created_at', { ascending: false }),
      supabase
        .from('payment_records')
        .select('id, provider, provider_payment_id, payment_method, status, created_at')
        .eq('order_id', order.id)
        .order('created_at', { ascending: false }),
    ])
    setItems(itemsRes.data || [])
    setHistory(histRes.data || [])
    setPaymentRecords(payRes.error ? [] : payRes.data || [])
  }

  const handleStatusUpdate = async (e) => {
    e.preventDefault()
    if (!selected || !nextStatus) return
    if (reason.trim().length < 3) {
      toast.error('Please enter a reason (minimum 3 characters).')
      return
    }
    setUpdating(true)
    try {
      const { data: updated, error: err } = await supabase.rpc('admin_update_order_status', {
        p_order_id: selected.id,
        p_to_status: nextStatus,
        p_reason: reason.trim(),
        p_manual_tracking_ref: trackingRef.trim() || null,
        p_courier_name: courierName.trim() || null,
        p_override: false,
      })
      if (err) throw err
      toast.success(`Order ${selected.order_number} updated to ${nextStatus}.`)
      await loadOrders()
      await openDetail({ ...selected, ...updated })
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Order status update rejected by RLS/RPC.'))
    } finally {
      setUpdating(false)
    }
  }

  const filtered = orders.filter((o) => {
    if (assignedOnly && o.assigned_staff_id !== user?.id) return false
    if (statusFilter !== 'all' && o.order_status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.user_profiles?.full_name || '').toLowerCase().includes(q) ||
      (o.manual_tracking_ref || '').toLowerCase().includes(q)
    )
  })

  const allowedTransitions = selected
    ? (NEXT_TRANSITIONS[selected.order_status] || []).filter((to) => {
        if (canUpdateOrders) return true
        if (canUpdateDelivery) {
          return ['packed', 'shipped'].includes(selected.order_status) && ['shipped', 'delivered'].includes(to)
        }
        return false
      })
    : []

  const columns = [
    {
      key: 'order_number',
      label: 'Order',
      render: (r) => (
        <div>
          <p className="font-mono font-bold">{r.order_number}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.placed_at)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold">{r.user_profiles?.full_name || 'Customer'}</p>
          <p className="text-[var(--color-text-muted)]">
            {r.assigned_staff_id === user?.id ? 'Assigned to you' : r.shipping_address_snapshot?.city || 'India'}
          </p>
        </div>
      ),
    },
    {
      key: 'order_status',
      label: 'Status',
      render: (r) => (
        <Badge tone={STATUS_TONE[r.order_status] || 'neutral'}>
          {r.order_status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'grand_total',
      label: 'Total (INR)',
      align: 'right',
      render: (r) => <span className="tabular-nums font-bold">{formatINR(r.grand_total)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => openDetail(r)}>
          <Eye className="h-3.5 w-3.5" />
          Process
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff Order Operations"
        subtitle="Inspect order snapshots and execute permitted order-status transitions. Financial totals and payment status remain immutable."
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search order number, tracking ref…" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-44">
          <option value="all">All Statuses</option>
          {Object.keys(NEXT_TRANSITIONS).map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </Select>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <input type="checkbox" checked={assignedOnly} onChange={(e) => setAssignedOnly(e.target.checked)} />
          Assigned to me only
        </label>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadOrders}
        emptyTitle="No matching orders"
        emptyDescription="Customer orders appear here once placed through checkout."
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Order ${selected.order_number}` : ''}
        subtitle={selected ? `Placed ${formatDateTime(selected.placed_at)} · Payment: ${selected.payment_status}` : ''}
        size="xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="p-4 text-xs">
                <p className="mb-1 font-bold uppercase text-[var(--color-text-muted)]">Shipping Address Snapshot</p>
                <p className="font-bold">{selected.shipping_address_snapshot?.recipient_name}</p>
                <p>{selected.shipping_address_snapshot?.address_line1}</p>
                <p>
                  {selected.shipping_address_snapshot?.city}, {selected.shipping_address_snapshot?.state} —{' '}
                  {selected.shipping_address_snapshot?.pincode}
                </p>
              </Card>
              <Card className="p-4 text-xs">
                <p className="mb-1 font-bold uppercase text-[var(--color-text-muted)]">Order Totals (Read-only)</p>
                <p>Subtotal: {formatINR(selected.subtotal)}</p>
                <p>Discount: -{formatINR(selected.discount_total)}</p>
                <p>Shipping: {formatINR(selected.shipping_charge)}</p>
                <p className="mt-1 font-extrabold text-[var(--color-brand-primary)]">
                  Grand Total: {formatINR(selected.grand_total)}
                </p>
                {paymentRecords[0] && (
                  <p className="mt-1 font-mono text-[11px] text-[var(--color-text-secondary)]">
                    {String(paymentRecords[0].provider || 'razorpay').toUpperCase()} (
                    {String(paymentRecords[0].payment_method || 'razorpay').toUpperCase()})
                    {paymentRecords[0].provider_payment_id ? ` · ${paymentRecords[0].provider_payment_id}` : ''}
                  </p>
                )}
              </Card>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-[var(--color-text-muted)]">Ordered Items</h3>
              <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] p-3 text-xs">
                {items.map((it) => (
                  <li key={it.id} className="flex justify-between py-1.5">
                    <span>
                      <strong>{it.product_name_snapshot}</strong> ({it.sku_snapshot}) × {it.quantity}
                    </span>
                    <span className="tabular-nums font-bold">{formatINR(it.line_total)}</span>
                  </li>
                ))}
              </ul>
            </div>

            {allowedTransitions.length > 0 && (
              <form onSubmit={handleStatusUpdate} className="space-y-3 rounded-xl bg-[var(--color-surface-subtle)] p-4">
                <h3 className="text-xs font-bold uppercase">Update Order Status</h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Next Status" htmlFor="stf-ord-status" required>
                    <Select id="stf-ord-status" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      {allowedTransitions.map((s) => (
                        <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Courier Name" htmlFor="stf-ord-cour">
                    <Input id="stf-ord-cour" value={courierName} onChange={(e) => setCourierName(e.target.value)} />
                  </Field>
                  <Field label="Tracking Reference" htmlFor="stf-ord-trk">
                    <Input id="stf-ord-trk" value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} />
                  </Field>
                </div>
                <Field label="Operational Reason / Note" htmlFor="stf-ord-reason" required>
                  <Textarea
                    id="stf-ord-reason"
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason for status update (recorded in audit history)…"
                    required
                  />
                </Field>
                <Button type="submit" variant="primary" size="sm" loading={updating}>
                  Update Order Status
                </Button>
              </form>
            )}

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-[var(--color-text-muted)]">
                Status History ({history.length})
              </h3>
              <ul className="space-y-1.5 text-xs">
                {history.map((h) => (
                  <li key={h.id} className="rounded-lg border border-[var(--color-border)] p-2">
                    <div className="flex justify-between font-semibold">
                      <span>{h.from_status ? `${h.from_status} → ${h.to_status}` : h.to_status}</span>
                      <span className="text-[var(--color-text-muted)]">{formatDateTime(h.created_at)}</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)]">{h.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
