import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, ReceiptIndianRupee } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card, StatCard } from '../../../components/ui/Card'
import { DataTable } from '../../../components/ui/DataTable'
import { ErrorState, PageHeader } from '../../../components/ui/FeedbackStates'
import { formatDateTime, formatINR } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'

export function StaffFinancePage() {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('reports.export')

  const [orders, setOrders] = useState([])
  const [taxes, setTaxes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadFinance = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [ordRes, taxRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, order_number, order_status, payment_status, subtotal, discount_total, tax_total, shipping_charge, grand_total, placed_at')
          .order('placed_at', { ascending: false })
          .limit(200),
        supabase.from('tax_categories').select('*').eq('is_active', true).order('name'),
      ])
      if (ordRes.error) throw ordRes.error
      setOrders(ordRes.data || [])
      setTaxes(taxRes.error ? [] : taxRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load financial summaries.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFinance()
  }, [loadFinance])

  const totals = useMemo(() => {
    let paid = 0
    let unpaid = 0
    let taxCollected = 0
    let refundQueue = 0
    for (const o of orders) {
      if (o.payment_status === 'paid' && !['cancelled', 'refunded'].includes(o.order_status)) {
        paid += Number(o.grand_total || 0)
        taxCollected += Number(o.tax_total || 0)
      } else if (o.payment_status === 'unpaid' && o.order_status !== 'cancelled') {
        unpaid += Number(o.grand_total || 0)
      }
      if (['return_requested', 'returned', 'refund_pending'].includes(o.order_status)) {
        refundQueue += 1
      }
    }
    return { paid, unpaid, taxCollected, refundQueue }
  }, [orders])

  const handleExportCsv = () => {
    const header = ['Order Number', 'Order Status', 'Payment Status', 'Subtotal', 'Discount', 'GST Tax', 'Shipping', 'Grand Total', 'Placed At']
    const rows = orders.map((o) => [
      o.order_number,
      o.order_status,
      o.payment_status,
      o.subtotal,
      o.discount_total,
      o.tax_total,
      o.shipping_charge,
      o.grand_total,
      o.placed_at,
    ])
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `buyzen-finance-summary-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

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
      key: 'status',
      label: 'Order / Payment',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="neutral">{r.order_status.replace(/_/g, ' ')}</Badge>
          <Badge tone={r.payment_status === 'paid' ? 'success' : 'warning'}>{r.payment_status}</Badge>
        </div>
      ),
    },
    {
      key: 'tax',
      label: 'GST Tax',
      align: 'right',
      render: (r) => <span className="tabular-nums text-xs">{formatINR(r.tax_total)}</span>,
    },
    {
      key: 'grand_total',
      label: 'Grand Total',
      align: 'right',
      render: (r) => <span className="tabular-nums font-bold">{formatINR(r.grand_total)}</span>,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance, Tax & Refund Summaries"
        subtitle="Read-only financial & GST reporting for Accountant role. Payment status and GST settings remain administrator-controlled."
        actions={
          canExport &&
          orders.length > 0 && (
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          )
        }
      />

      {error && <ErrorState description={error} onRetry={loadFinance} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ReceiptIndianRupee} label="Confirmed Paid Sales" value={formatINR(totals.paid)} hint="Excludes cancelled/refunded" />
        <StatCard icon={ReceiptIndianRupee} label="Unpaid Active Orders" value={formatINR(totals.unpaid)} hint="Pending payment collection" />
        <StatCard icon={ReceiptIndianRupee} label="GST Recorded (Paid)" value={formatINR(totals.taxCollected)} hint="From configured GST rules" />
        <StatCard icon={ReceiptIndianRupee} label="Refund/Return Queue" value={totals.refundQueue} hint="Orders requiring review" />
      </div>

      {taxes.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold">Active Tax Categories (Read-only)</h2>
          <div className="flex flex-wrap gap-2">
            {taxes.map((t) => (
              <Badge key={t.id} tone="brand">
                {t.name}: CGST {t.cgst_rate}% + SGST {t.sgst_rate}% (IGST {t.igst_rate}%)
              </Badge>
            ))}
          </div>
        </Card>
      )}

      <DataTable
        columns={columns}
        rows={orders}
        loading={loading}
        emptyTitle="No financial records yet"
      />
    </div>
  )
}
