import { useCallback, useEffect, useState } from 'react'
import {
  CreditCard,
  Download,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Webhook,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, SearchInput, Select, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDateTime, formatINR } from '../../lib/formatters'
import { downloadInvoicePdf, openPrintableInvoiceWindow } from '../../lib/invoicePdf'
import { initiateServerRefund, reconcileOrderPayment } from '../../lib/razorpayService'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const PAY_TONE = {
  paid: 'success',
  authorized: 'brand',
  pending: 'warning',
  created: 'neutral',
  unpaid: 'neutral',
  failed: 'danger',
  cancelled: 'danger',
  refund_pending: 'warning',
  partially_refunded: 'warning',
  refunded: 'neutral',
}

export function PaymentsPage() {
  const { hasPermission, isSuperAdmin } = useAuth()
  const toast = useToast()
  const canRefund = isSuperAdmin || hasPermission('orders.update') || hasPermission('reports.read')

  const [tab, setTab] = useState('transactions') // transactions | invoices | refunds | webhooks
  const [payments, setPayments] = useState([])
  const [invoices, setInvoices] = useState([])
  const [refunds, setRefunds] = useState([])
  const [webhooks, setWebhooks] = useState([])
  const [reconLogs, setReconLogs] = useState([])
  const [ordersMap, setOrdersMap] = useState({})
  const [profilesMap, setProfilesMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [methodFilter, setMethodFilter] = useState('all')
  const [reconcilingOrderId, setReconcilingOrderId] = useState('')

  // Refund modal
  const [refundTarget, setRefundTarget] = useState(null)
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [restockApproved, setRestockApproved] = useState(false)
  const [submittingRefund, setSubmittingRefund] = useState(false)

  const loadData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [payRes, invRes, refRes, whRes, recRes, ordRes] = await Promise.all([
        supabase.from('payment_records').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('invoices').select('*').order('issued_at', { ascending: false }).limit(200),
        supabase.from('refunds').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('razorpay_webhook_events').select('*').order('received_at', { ascending: false }).limit(100),
        supabase.from('payment_reconciliation_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase
          .from('orders')
          .select('id, order_number, customer_id, order_status, payment_status, grand_total, razorpay_order_id, placed_at')
          .order('placed_at', { ascending: false })
          .limit(250),
      ])

      if (payRes.error) throw payRes.error
      const oMap = {}
      const custIds = new Set()
      for (const o of ordRes.data || []) {
        oMap[o.id] = o
        if (o.customer_id) custIds.add(o.customer_id)
      }
      for (const p of payRes.data || []) {
        if (p.customer_id) custIds.add(p.customer_id)
      }

      const pMap = {}
      if (custIds.size > 0) {
        const { data: profs } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', Array.from(custIds))
        for (const pr of profs || []) pMap[pr.id] = pr
      }

      setOrdersMap(oMap)
      setProfilesMap(pMap)
      setPayments(payRes.data || [])
      setInvoices(invRes.error ? [] : invRes.data || [])
      setRefunds(refRes.error ? [] : refRes.data || [])
      setWebhooks(whRes.error ? [] : whRes.data || [])
      setReconLogs(recRes.error ? [] : recRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load payment records.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const openRefundModal = (payRec) => {
    const remaining = Math.max(0, Number(payRec.amount || 0) - Number(payRec.refunded_amount || 0))
    setRefundTarget(payRec)
    setRefundAmount(remaining.toFixed(2))
    setRefundReason('')
    setRestockApproved(false)
  }

  const handleRefundSubmit = async (e) => {
    e.preventDefault()
    if (!refundTarget) return
    setSubmittingRefund(true)
    try {
      await initiateServerRefund({
        paymentRecordId: refundTarget.id,
        amountInr: Number(refundAmount),
        reason: refundReason.trim(),
        restockApproved,
      })
      toast.success('Refund initiated via Razorpay backend and recorded.')
      setRefundTarget(null)
      await loadData()
    } catch (err) {
      toast.error(err?.message || 'Refund failed.')
    } finally {
      setSubmittingRefund(false)
    }
  }

  const handleReconcile = async (orderId) => {
    if (!orderId) return
    setReconcilingOrderId(orderId)
    try {
      const res = await reconcileOrderPayment(orderId)
      toast.success(`Reconciled (${res.action_taken}): status is now "${res.resolved_status}".`)
      await loadData()
    } catch (err) {
      toast.error(err?.message || 'Reconciliation failed.')
    } finally {
      setReconcilingOrderId('')
    }
  }

  const filteredPayments = payments.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    if (methodFilter !== 'all' && (p.payment_method || '').toLowerCase() !== methodFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    const ord = ordersMap[p.order_id]
    const cust = profilesMap[p.customer_id || ord?.customer_id]
    return (
      (ord?.order_number || '').toLowerCase().includes(q) ||
      (p.provider_payment_id || '').toLowerCase().includes(q) ||
      (p.provider_order_id || '').toLowerCase().includes(q) ||
      (cust?.email || '').toLowerCase().includes(q) ||
      (cust?.full_name || '').toLowerCase().includes(q)
    )
  })

  const paymentColumns = [
    {
      key: 'order',
      label: 'Order & Customer',
      render: (r) => {
        const ord = ordersMap[r.order_id]
        const cust = profilesMap[r.customer_id || ord?.customer_id]
        return (
          <div>
            <p className="font-mono text-xs font-bold">{ord?.order_number || r.order_id.slice(0, 8)}</p>
            <p className="text-xs text-[var(--color-text-muted)]">{cust?.full_name || cust?.email || 'Customer'}</p>
          </div>
        )
      },
    },
    {
      key: 'ids',
      label: 'Razorpay References',
      render: (r) => (
        <div className="font-mono text-[11px]">
          <p>{r.provider_payment_id || 'Pending capture'}</p>
          <p className="text-[var(--color-text-muted)]">{r.provider_order_id || '—'}</p>
        </div>
      ),
    },
    {
      key: 'method',
      label: 'Method & Status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={PAY_TONE[r.status] || 'neutral'}>{String(r.status).replace(/_/g, ' ')}</Badge>
          <Badge tone="neutral">{String(r.payment_method || 'razorpay').toUpperCase()}</Badge>
          {r.signature_verified && <Badge tone="success">Verified</Badge>}
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Amount / Refunded',
      align: 'right',
      render: (r) => (
        <div className="tabular-nums text-xs">
          <p className="font-bold">{formatINR(r.amount)}</p>
          {Number(r.refunded_amount || 0) > 0 && (
            <p className="text-rose-500">Refunded: {formatINR(r.refunded_amount)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => {
        const remaining = Number(r.amount || 0) - Number(r.refunded_amount || 0)
        const eligibleRefund = canRefund && r.provider_payment_id && ['paid', 'partially_refunded'].includes(r.status) && remaining >= 1
        return (
          <div className="inline-flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              loading={reconcilingOrderId === r.order_id}
              onClick={() => handleReconcile(r.order_id)}
              title="Reconcile against Razorpay API"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reconcile
            </Button>
            {eligibleRefund && (
              <Button variant="secondary" size="sm" onClick={() => openRefundModal(r)}>
                <RotateCcw className="h-3.5 w-3.5" />
                Refund
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  const invoiceColumns = [
    {
      key: 'invoice_number',
      label: 'Invoice / Receipt #',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-[var(--color-brand-primary)]">{r.invoice_number}</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {r.is_gst_invoice ? 'GST Tax Invoice' : 'Non-GST Order Receipt'}
          </p>
        </div>
      ),
    },
    {
      key: 'order',
      label: 'Order & Buyer',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-semibold">{ordersMap[r.order_id]?.order_number || r.order_id.slice(0, 8)}</p>
          <p className="text-[var(--color-text-muted)]">{r.buyer_snapshot?.full_name || r.buyer_snapshot?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={r.status === 'issued' ? 'success' : 'danger'}>{r.status}</Badge>,
    },
    {
      key: 'grand_total',
      label: 'Grand Total',
      align: 'right',
      render: (r) => <span className="tabular-nums font-bold">{formatINR(r.grand_total)}</span>,
    },
    {
      key: 'issued_at',
      label: 'Issued At',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.issued_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Document',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => openPrintableInvoiceWindow(r)}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void downloadInvoicePdf(r)}>
            <Download className="h-3.5 w-3.5" />
            PDF
          </Button>
        </div>
      ),
    },
  ]

  const refundColumns = [
    {
      key: 'provider_refund_id',
      label: 'Razorpay Refund ID',
      render: (r) => <span className="font-mono text-xs font-bold">{r.provider_refund_id || 'Pending'}</span>,
    },
    {
      key: 'order',
      label: 'Order',
      render: (r) => <span className="font-mono text-xs">{ordersMap[r.order_id]?.order_number || r.order_id.slice(0, 8)}</span>,
    },
    {
      key: 'type',
      label: 'Type & Status',
      render: (r) => (
        <div className="flex gap-1.5">
          <Badge tone={r.status === 'processed' ? 'success' : r.status === 'failed' ? 'danger' : 'warning'}>{r.status}</Badge>
          <Badge tone="neutral">{r.refund_type}</Badge>
        </div>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      render: (r) => <span className="tabular-nums font-bold">{formatINR(r.amount)}</span>,
    },
    { key: 'reason', label: 'Reason', render: (r) => <span className="text-xs">{r.reason}</span> },
    {
      key: 'created_at',
      label: 'Initiated',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span>,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments, Refunds & Invoices"
        subtitle="Audit Razorpay transactions, issue full/partial server-verified refunds, reconcile inconsistent statuses, inspect webhook logs, and download immutable invoices."
      />

      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'transactions', label: `Transactions (${payments.length})`, icon: CreditCard },
          { key: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
          { key: 'refunds', label: `Refunds (${refunds.length})`, icon: RotateCcw },
          { key: 'webhooks', label: `Webhooks & Recon (${webhooks.length})`, icon: Webhook },
        ].map((item) => {
          const Icon = item.icon
          return (
            <Button
              key={item.key}
              variant={tab === item.key ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setTab(item.key)}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Button>
          )
        })}
      </div>

      {tab === 'transactions' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Search order #, pay_id, customer…" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-40">
              <option value="all">All Statuses</option>
              {Object.keys(PAY_TONE).map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </Select>
            <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-auto min-w-36">
              <option value="all">All Methods</option>
              {['upi', 'card', 'netbanking', 'wallet', 'emi', 'paylater', 'razorpay'].map((m) => (
                <option key={m} value={m}>{m.toUpperCase()}</option>
              ))}
            </Select>
          </div>

          <DataTable
            columns={paymentColumns}
            rows={filteredPayments}
            loading={loading}
            error={error}
            onRetry={loadData}
            emptyTitle="No payment transactions recorded yet"
            emptyDescription="Server-verified Razorpay payments will appear here automatically."
          />
        </>
      )}

      {tab === 'invoices' && (
        <DataTable
          columns={invoiceColumns}
          rows={invoices}
          loading={loading}
          error={error}
          onRetry={loadData}
          emptyTitle="No invoices issued yet"
          emptyDescription="Sequential GST Tax Invoices or Non-GST Order Receipts are generated automatically upon verified payment."
        />
      )}

      {tab === 'refunds' && (
        <DataTable
          columns={refundColumns}
          rows={refunds}
          loading={loading}
          error={error}
          onRetry={loadData}
          emptyTitle="No refunds recorded"
          emptyDescription="Full or partial Razorpay refunds initiated by authorized staff appear here."
        />
      )}

      {tab === 'webhooks' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-bold">Razorpay Webhook Events ({webhooks.length})</h2>
            {webhooks.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No webhook deliveries logged yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-xs">
                {webhooks.map((w) => (
                  <li key={w.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold">{w.event_type}</span>
                      <Badge tone={w.processing_status === 'processed' ? 'success' : w.processing_status === 'failed' ? 'danger' : 'warning'}>
                        {w.processing_status}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                      {w.event_id} · {formatDateTime(w.received_at)}
                    </p>
                    {w.error_message && <p className="mt-0.5 text-rose-500">{w.error_message}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-bold">Reconciliation Audit Logs ({reconLogs.length})</h2>
            {reconLogs.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">No manual reconciliations performed yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)] text-xs">
                {reconLogs.map((rl) => (
                  <li key={rl.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold">{rl.provider_order_id || rl.order_id}</span>
                      <Badge tone="brand">{rl.action_taken}</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {rl.previous_status} → {rl.resolved_status} · {rl.notes}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">{formatDateTime(rl.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Refund Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Initiate Razorpay Refund"
        subtitle={refundTarget ? `Payment ID: ${refundTarget.provider_payment_id}` : ''}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="refund-form" loading={submittingRefund}>
              Initiate Refund
            </Button>
          </>
        }
      >
        {refundTarget && (
          <form id="refund-form" onSubmit={handleRefundSubmit} className="space-y-4">
            <div className="rounded-xl bg-[var(--color-surface-subtle)] p-3 text-xs">
              <p>Captured Amount: <strong>{formatINR(refundTarget.amount)}</strong></p>
              <p>Already Refunded: <strong>{formatINR(refundTarget.refunded_amount || 0)}</strong></p>
              <p>
                Refundable Balance:{' '}
                <strong>{formatINR(Math.max(0, Number(refundTarget.amount) - Number(refundTarget.refunded_amount || 0)))}</strong>
              </p>
            </div>
            <Field label="Refund Amount (INR)" htmlFor="ref-amt" required>
              <Input
                id="ref-amt"
                type="number"
                step="0.01"
                min="1"
                max={Math.max(1, Number(refundTarget.amount) - Number(refundTarget.refunded_amount || 0))}
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                required
              />
            </Field>
            <Field label="Refund Reason" htmlFor="ref-reason" required>
              <Textarea
                id="ref-reason"
                rows={2}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for full or partial refund (recorded in Razorpay & audit logs)"
                required
              />
            </Field>
            <Checkbox
              id="ref-restock"
              label="Return/restock inspection confirmed (do not auto-restock unless item is eligible)"
              checked={restockApproved}
              onChange={setRestockApproved}
            />
          </form>
        )}
      </Modal>
    </div>
  )
}
