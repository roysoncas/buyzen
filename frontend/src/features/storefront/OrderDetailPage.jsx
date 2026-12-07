import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  Package,
  Printer,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { Field, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatDateTime, formatINR } from '../../lib/formatters'
import { downloadInvoicePdf, openPrintableInvoiceWindow } from '../../lib/invoicePdf'
import { initiateVerifiedRazorpayPayment } from '../../lib/razorpayService'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { PaymentModeSelector } from './components/PaymentModeSelector'
import { fetchCustomerOrderDetail } from './services/accountService'

const MILESTONES = ['pending', 'confirmed', 'packed', 'shipped', 'delivered']

export function OrderDetailPage() {
  const { id } = useParams()
  const { user, loading: authLoading } = useAuth()
  const toast = useToast()

  const [order, setOrder] = useState(null)
  const [invoiceDoc, setInvoiceDoc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [showReturnForm, setShowReturnForm] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [submittingAction, setSubmittingAction] = useState(false)
  const [showPayPanel, setShowPayPanel] = useState(false)
  const [selectedPayMode, setSelectedPayMode] = useState('all')
  const [payingOnline, setPayingOnline] = useState(false)

  const loadOrder = useCallback(async () => {
    if (!user || !id) return
    setLoading(true)
    setError(null)
    try {
      const detail = await fetchCustomerOrderDetail(id)
      setOrder(detail)
      if (detail?.id && supabase) {
        const { data: inv } = await supabase
          .from('invoices')
          .select('*')
          .eq('order_id', detail.id)
          .eq('status', 'issued')
          .order('issued_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        setInvoiceDoc(inv || null)
      }
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load order details.'))
    } finally {
      setLoading(false)
    }
  }, [user, id])

  useEffect(() => {
    void loadOrder()
  }, [loadOrder])

  if (!authLoading && !user) {
    return <Navigate to={`/login?redirect=/account/orders/${id}`} replace />
  }

  const handleCancel = async () => {
    if (!order) return
    if (!window.confirm(`Cancel order ${order.order_number}? Reserved stock will be released.`)) {
      return
    }
    setSubmittingAction(true)
    try {
      const { error: err } = await supabase.rpc('customer_cancel_order', {
        p_order_id: order.id,
        p_reason: 'Cancelled by customer from Order Detail page',
      })
      if (err) throw err
      toast.success(`Order ${order.order_number} cancelled.`)
      await loadOrder()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not cancel order.'))
    } finally {
      setSubmittingAction(false)
    }
  }

  const handleRequestReturn = async (e) => {
    e.preventDefault()
    if (!order) return
    if (returnReason.trim().length < 5) {
      toast.error('Please enter a return reason (at least 5 characters).')
      return
    }
    setSubmittingAction(true)
    try {
      const { error: err } = await supabase.rpc('customer_request_return', {
        p_order_id: order.id,
        p_reason: returnReason.trim(),
      })
      if (err) throw err
      toast.success('Return request submitted for admin review.')
      setShowReturnForm(false)
      setReturnReason('')
      await loadOrder()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not submit return request.'))
    } finally {
      setSubmittingAction(false)
    }
  }

  const handlePayNow = async () => {
    if (!order) return
    setPayingOnline(true)
    try {
      const addr = order.shipping_address_snapshot || {}
      const result = await initiateVerifiedRazorpayPayment({
        order,
        selectedMode: selectedPayMode,
        customer: {
          name: addr.recipient_name || '',
          email: user?.email || '',
          phone: addr.phone || '',
        },
      })

      if (result.status === 'paid') {
        toast.success(`Payment verified (${result.provider_payment_id})!`)
        setShowPayPanel(false)
        await loadOrder()
      } else if (result.status === 'authorized' || result.status === 'verification_pending') {
        toast.info(result.errorDescription || 'Payment awaiting backend verification/webhook.')
        await loadOrder()
      } else if (result.status === 'failed') {
        toast.error(result.errorDescription || 'Payment failed.')
        await loadOrder()
      }
    } catch (err) {
      toast.error(err?.message || 'Could not launch verified Razorpay Checkout.')
    } finally {
      setPayingOnline(false)
    }
  }

  const stepIndex = order ? MILESTONES.indexOf(order.order_status) : -1
  const addr = order?.shipping_address_snapshot || {}

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/account/orders" className="hover:text-[var(--color-brand-primary)]">My Orders</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">
          {order?.order_number || 'Order Detail'}
        </span>
      </nav>

      {error && <ErrorState description={error} onRetry={loadOrder} />}

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : !order ? (
        <EmptyState
          title="Order not found"
          description="This order could not be found under your account."
          action={
            <Link to="/account/orders">
              <Button variant="primary" size="sm">Back to Orders</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Header & Actions */}
          <Card className="flex flex-wrap items-start justify-between gap-4 p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Package className="h-5 w-5 text-[var(--color-brand-primary)]" />
                <h1 className="font-mono text-xl font-extrabold">{order.order_number}</h1>
                <Badge
                  tone={
                    order.order_status === 'delivered'
                      ? 'success'
                      : order.order_status === 'cancelled'
                        ? 'danger'
                        : 'brand'
                  }
                >
                  {String(order.order_status).replace(/_/g, ' ')}
                </Badge>
                <Badge tone="neutral">Payment: {order.payment_status}</Badge>
              </div>
              <p className="mt-1.5 text-xs text-[var(--color-text-muted)]">
                Placed on {formatDateTime(order.placed_at)}
                {order.courier_name ? ` · Courier: ${order.courier_name}` : ''}
                {order.manual_tracking_ref ? ` · Tracking Ref: ${order.manual_tracking_ref}` : ''}
                {order.shipment?.tracking_url && (
                  <>
                    {' · '}
                    <a
                      href={order.shipment.tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-brand-primary)] hover:underline"
                    >
                      Track Shipment <ExternalLink className="h-3 w-3" />
                    </a>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {invoiceDoc && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openPrintableInvoiceWindow(invoiceDoc)}
                  >
                    <Printer className="h-4 w-4" />
                    View / Print {invoiceDoc.is_gst_invoice ? 'Tax Invoice' : 'Receipt'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void downloadInvoicePdf(invoiceDoc)}
                  >
                    <Download className="h-4 w-4" />
                    Download PDF
                  </Button>
                </>
              )}
              {['unpaid', 'pending', 'failed'].includes(order.payment_status) &&
                ['pending', 'confirmed'].includes(order.order_status) && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setShowPayPanel((v) => !v)}
                  >
                    <CreditCard className="h-4 w-4" />
                    Pay Now (Razorpay)
                  </Button>
                )}
              {['pending', 'confirmed'].includes(order.order_status) && (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={submittingAction}
                  onClick={handleCancel}
                  className="text-[var(--color-danger)]"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel Order
                </Button>
              )}
              {order.order_status === 'delivered' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowReturnForm((v) => !v)}
                >
                  <RotateCcw className="h-4 w-4" />
                  Request Return
                </Button>
              )}
            </div>
          </Card>

          {showPayPanel && ['unpaid', 'pending', 'failed'].includes(order.payment_status) && (
            <Card className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Pay {formatINR(order.grand_total)} via Razorpay (All Modes)</h2>
                <Badge tone="brand">UPI · Card · Netbanking · Wallet · EMI</Badge>
              </div>
              <PaymentModeSelector
                value={selectedPayMode}
                onChange={setSelectedPayMode}
                includeCod={false}
                compact
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" size="sm" loading={payingOnline} onClick={handlePayNow}>
                  <CreditCard className="h-4 w-4" />
                  Launch Razorpay Checkout
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setShowPayPanel(false)}>
                  Cancel
                </Button>
              </div>
            </Card>
          )}

          {showReturnForm && (
            <Card className="p-5">
              <form onSubmit={handleRequestReturn} className="space-y-3">
                <Field label="Reason for Return Request" htmlFor="ret-reason" required>
                  <Textarea
                    id="ret-reason"
                    rows={3}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Describe the issue with your delivered item(s)..."
                    required
                  />
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" size="sm" loading={submittingAction}>
                    Submit Return Request
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowReturnForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {/* Visual Fulfillment Progress Bar (for non-cancelled orders) */}
          {stepIndex >= 0 && (
            <Card className="p-6">
              <h2 className="mb-4 text-sm font-bold">Fulfillment Progress</h2>
              <div className="grid grid-cols-5 gap-2">
                {MILESTONES.map((stage, idx) => {
                  const completed = idx <= stepIndex
                  return (
                    <div key={stage} className="flex flex-col items-center text-center">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${
                          completed
                            ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)] text-white'
                            : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]'
                        }`}
                      >
                        {completed ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                      </div>
                      <span className="mt-2 text-[11px] font-bold capitalize text-[var(--color-text-primary)]">
                        {stage}
                      </span>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}

          {/* Items & Financial Summary */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-6 lg:col-span-7">
              <h2 className="mb-4 text-base font-bold">Ordered Items ({(order.items || []).length})</h2>
              <ul className="divide-y divide-[var(--color-border)]">
                {(order.items || []).map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div>
                      <p className="text-sm font-bold">{item.product_name_snapshot}</p>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        SKU: {item.sku_snapshot}
                        {item.variant_snapshot?.variant_name
                          ? ` · ${item.variant_snapshot.variant_name}`
                          : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                        Qty {item.quantity} × {formatINR(item.unit_price)}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-extrabold">
                      {formatINR(item.line_total)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            <div className="space-y-6 lg:col-span-5">
              <Card className="p-6">
                <h2 className="mb-3 text-base font-bold">Payment Breakdown</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[var(--color-text-secondary)]">Subtotal</dt>
                    <dd className="tabular-nums font-semibold">{formatINR(order.subtotal)}</dd>
                  </div>
                  {Number(order.discount_total) > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <dt>
                        Coupon Discount
                        {order.coupon_code_snapshot ? ` (${order.coupon_code_snapshot})` : ''}
                      </dt>
                      <dd className="tabular-nums font-semibold">-{formatINR(order.discount_total)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-[var(--color-text-secondary)]">Shipping</dt>
                    <dd className="tabular-nums font-semibold">{formatINR(order.shipping_charge)}</dd>
                  </div>
                  {Number(order.taxable_amount) > 0 && Number(order.tax_total) > 0 && (
                    <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                      <dt>Taxable Value</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.taxable_amount)}</dd>
                    </div>
                  )}
                  {Number(order.cgst_total) > 0 && (
                    <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                      <dt>CGST</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.cgst_total)}</dd>
                    </div>
                  )}
                  {Number(order.sgst_total) > 0 && (
                    <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                      <dt>SGST</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.sgst_total)}</dd>
                    </div>
                  )}
                  {Number(order.igst_total) > 0 && (
                    <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                      <dt>IGST</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.igst_total)}</dd>
                    </div>
                  )}
                  {Number(order.tax_total) > 0 && Number(order.cgst_total || 0) === 0 && Number(order.igst_total || 0) === 0 && (
                    <div className="flex justify-between">
                      <dt className="text-[var(--color-text-secondary)]">GST Tax</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.tax_total)}</dd>
                    </div>
                  )}
                  {Number(order.shipping_tax_amount) > 0 && (
                    <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                      <dt>Shipping GST</dt>
                      <dd className="tabular-nums font-semibold">{formatINR(order.shipping_tax_amount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[var(--color-border)] pt-3 text-base">
                    <dt className="font-extrabold">Grand Total</dt>
                    <dd className="tabular-nums font-extrabold text-[var(--color-brand-primary)]">
                      {formatINR(order.grand_total)}
                    </dd>
                  </div>
                  {invoiceDoc && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3 text-xs">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 font-bold text-[var(--color-text-primary)]">
                          <FileText className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" />
                          {invoiceDoc.invoice_number}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {invoiceDoc.is_gst_invoice ? 'GST Tax Invoice' : 'Non-GST Order Receipt'}
                        </p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => void downloadInvoicePdf(invoiceDoc)}>
                        PDF
                      </Button>
                    </div>
                  )}
                  {order.latest_payment?.provider_payment_id && (
                    <div className="mt-3 rounded-xl bg-[var(--color-surface-subtle)] p-3 text-xs">
                      <p className="font-bold text-[var(--color-text-primary)]">Razorpay Receipt</p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-secondary)]">
                        ID: {order.latest_payment.provider_payment_id}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Method: {String(order.latest_payment.payment_method || 'razorpay').toUpperCase()} · Status: {order.latest_payment.status}
                      </p>
                    </div>
                  )}
                </dl>
              </Card>

              <Card className="p-6">
                <h2 className="mb-2 flex items-center gap-2 text-base font-bold">
                  <MapPin className="h-4 w-4 text-[var(--color-brand-primary)]" />
                  Delivery Address
                </h2>
                <p className="text-sm font-bold">{addr.recipient_name}</p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {addr.address_line1}
                  {addr.address_line2 ? `, ${addr.address_line2}` : ''}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {addr.city}, {addr.state} — {addr.pincode}, {addr.country || 'India'}
                </p>
                {addr.phone && (
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">Phone: {addr.phone}</p>
                )}
              </Card>
            </div>
          </div>

          {/* Status History Timeline */}
          <Card className="p-6">
            <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
              <Truck className="h-4 w-4 text-[var(--color-brand-primary)]" />
              Order Status Timeline
            </h2>
            {(order.history || []).length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No status events recorded yet.</p>
            ) : (
              <ol className="space-y-4 border-l-2 border-[var(--color-border)] pl-5">
                {(order.history || []).map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full bg-[var(--color-brand-primary)]" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold uppercase">
                        {String(h.to_status).replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] text-[var(--color-text-muted)]">
                        {formatDateTime(h.created_at)}
                      </span>
                    </div>
                    {h.reason && (
                      <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{h.reason}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
