import { useCallback, useEffect, useState } from 'react'
import { Truck } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Field, Input, SearchInput, Select, Textarea } from '../../../components/ui/FormFields'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../hooks/useToast'
import { formatDateTime } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { updateStaffDeliveryRecord } from '../services/staffService'

const DISPATCH_STAGES = [
  'ready_to_pack',
  'packed',
  'dispatched',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'delivery_exception',
]

export function StaffDeliveryPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canUpdateDelivery =
    hasPermission('delivery.update') ||
    hasPermission('delivery.dispatch') ||
    hasPermission('shipments.manage') ||
    hasPermission('shipping.update')

  const [orders, setOrders] = useState([])
  const [shipmentsMap, setShipmentsMap] = useState(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const [selectedOrder, setSelectedOrder] = useState(null)
  const [dispatchStatus, setDispatchStatus] = useState('dispatched')
  const [courierName, setCourierName] = useState('')
  const [trackingRef, setTrackingRef] = useState('')
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [exceptionReason, setExceptionReason] = useState('')
  const [saving, setSaving] = useState(false)

  const loadDeliveryQueue = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [ordRes, shipRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, order_number, order_status, manual_tracking_ref, courier_name, delivery_notes, shipping_address_snapshot, placed_at')
          .in('order_status', ['confirmed', 'processing', 'packed', 'shipped', 'delivered'])
          .order('placed_at', { ascending: false }),
        supabase.from('shipment_records').select('*'),
      ])
      if (ordRes.error) throw ordRes.error
      const sMap = new Map()
      for (const s of shipRes.data || []) sMap.set(s.order_id, s)
      setOrders(ordRes.data || [])
      setShipmentsMap(sMap)
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load delivery queue.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDeliveryQueue()
  }, [loadDeliveryQueue])

  const openManage = (order) => {
    const rec = shipmentsMap.get(order.id)
    setSelectedOrder(order)
    setDispatchStatus(rec?.dispatch_status || (order.order_status === 'packed' ? 'dispatched' : order.order_status === 'shipped' ? 'in_transit' : 'ready_to_pack'))
    setCourierName(rec?.courier_name || order.courier_name || '')
    setTrackingRef(rec?.tracking_ref || order.manual_tracking_ref || '')
    setDeliveryNotes(rec?.delivery_notes || order.delivery_notes || '')
    setExceptionReason(rec?.exception_reason || '')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!selectedOrder) return
    if (dispatchStatus === 'delivery_exception' && exceptionReason.trim().length < 3) {
      toast.error('Please specify the delivery exception reason.')
      return
    }
    setSaving(true)
    try {
      await updateStaffDeliveryRecord({
        orderId: selectedOrder.id,
        dispatchStatus,
        courierName: courierName.trim(),
        trackingRef: trackingRef.trim(),
        deliveryNotes: deliveryNotes.trim(),
        exceptionReason: exceptionReason.trim(),
      })
      toast.success(`Shipment updated for ${selectedOrder.order_number}.`)
      setSelectedOrder(null)
      await loadDeliveryQueue()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update shipment record.'))
    } finally {
      setSaving(false)
    }
  }

  const filtered = orders.filter((o) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const rec = shipmentsMap.get(o.id)
    return (
      o.order_number.toLowerCase().includes(q) ||
      (o.shipping_address_snapshot?.city || '').toLowerCase().includes(q) ||
      (rec?.tracking_ref || o.manual_tracking_ref || '').toLowerCase().includes(q)
    )
  })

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
      key: 'dest',
      label: 'Delivery Destination',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold">{r.shipping_address_snapshot?.recipient_name || 'Customer'}</p>
          <p className="text-[var(--color-text-muted)]">
            {r.shipping_address_snapshot?.city}, {r.shipping_address_snapshot?.state} —{' '}
            {r.shipping_address_snapshot?.pincode}
          </p>
        </div>
      ),
    },
    {
      key: 'stage',
      label: 'Dispatch Status',
      render: (r) => {
        const rec = shipmentsMap.get(r.id)
        const stage = rec?.dispatch_status || r.order_status
        return (
          <div className="space-y-1">
            <Badge tone={stage === 'delivered' ? 'success' : stage === 'delivery_exception' ? 'danger' : 'brand'}>
              {String(stage).replace(/_/g, ' ')}
            </Badge>
            {(rec?.tracking_ref || r.manual_tracking_ref) && (
              <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {rec?.courier_name || r.courier_name ? `${rec?.courier_name || r.courier_name} · ` : ''}
                {rec?.tracking_ref || r.manual_tracking_ref}
              </p>
            )}
          </div>
        )
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => openManage(r)}>
          <Truck className="h-3.5 w-3.5" />
          Update Delivery
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Delivery & Shipment Management"
        subtitle="Manage manual dispatch status, tracking references, and delivery exceptions (no external courier API or price modifications)."
      />

      <SearchInput value={search} onChange={setSearch} placeholder="Search order, city, tracking ref…" />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadDeliveryQueue}
        emptyTitle="No orders in delivery pipeline"
        emptyDescription="Confirmed, packed, shipped, or delivered orders appear here."
      />

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Dispatch: ${selectedOrder.order_number}` : ''}
        subtitle={
          selectedOrder
            ? `${selectedOrder.shipping_address_snapshot?.recipient_name} · ${selectedOrder.shipping_address_snapshot?.city}, ${selectedOrder.shipping_address_snapshot?.pincode}`
            : ''
        }
      >
        {selectedOrder && (
          <div className="space-y-4">
            <Card className="p-3.5 text-xs text-[var(--color-text-secondary)]">
              <p className="font-bold text-[var(--color-text-primary)]">Full Delivery Address</p>
              <p className="mt-1">
                {selectedOrder.shipping_address_snapshot?.address_line1}
                {selectedOrder.shipping_address_snapshot?.address_line2
                  ? `, ${selectedOrder.shipping_address_snapshot.address_line2}`
                  : ''}
              </p>
              <p>
                {selectedOrder.shipping_address_snapshot?.city},{' '}
                {selectedOrder.shipping_address_snapshot?.state} —{' '}
                {selectedOrder.shipping_address_snapshot?.pincode}
              </p>
              <p className="mt-1">Phone: {selectedOrder.shipping_address_snapshot?.phone || 'N/A'}</p>
            </Card>

            {canUpdateDelivery ? (
              <form onSubmit={handleSave} className="space-y-3">
                <Field label="Dispatch Status" htmlFor="del-status" required>
                  <Select id="del-status" value={dispatchStatus} onChange={(e) => setDispatchStatus(e.target.value)}>
                    {DISPATCH_STAGES.map((s) => (
                      <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                    ))}
                  </Select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Courier Name" htmlFor="del-cour">
                    <Input id="del-cour" value={courierName} onChange={(e) => setCourierName(e.target.value)} placeholder="e.g. Delhivery / BlueDart" />
                  </Field>
                  <Field label="Manual Tracking Reference" htmlFor="del-trk">
                    <Input id="del-trk" value={trackingRef} onChange={(e) => setTrackingRef(e.target.value)} placeholder="AWB / Tracking ID" />
                  </Field>
                </div>
                {dispatchStatus === 'delivery_exception' && (
                  <Field label="Delivery Exception Reason" htmlFor="del-exc" required>
                    <Input id="del-exc" value={exceptionReason} onChange={(e) => setExceptionReason(e.target.value)} placeholder="Customer unavailable / address issue" required />
                  </Field>
                )}
                <Field label="Delivery Notes" htmlFor="del-notes">
                  <Textarea id="del-notes" rows={2} value={deliveryNotes} onChange={(e) => setDeliveryNotes(e.target.value)} />
                </Field>
                <Button type="submit" variant="primary" size="md" loading={saving}>
                  Save Shipment Record
                </Button>
              </form>
            ) : (
              <p className="text-xs text-[var(--color-warning)]">Read-only delivery view.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
