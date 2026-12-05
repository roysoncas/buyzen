import { useCallback, useEffect, useState } from 'react'
import { Activity, Boxes, CheckCircle2, Headphones, ShoppingBag, Truck } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Card, StatCard } from '../../../components/ui/Card'
import { DataTable } from '../../../components/ui/DataTable'
import { ErrorState, PageHeader } from '../../../components/ui/FeedbackStates'
import { SearchInput, Select } from '../../../components/ui/FormFields'
import { formatDate, formatDateTime } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { fetchStaffDashboardSummary } from '../services/staffService'

export function StaffReportsPage() {
  const { user } = useAuth()
  const [days, setDays] = useState('30')
  const [summary, setSummary] = useState(null)
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const loadReport = useCallback(async () => {
    if (!supabase || !user?.id) return
    setLoading(true)
    setError(null)
    try {
      const daysNum = Number(days) || 30
      const sinceIso = new Date(Date.now() - daysNum * 86400000).toISOString()
      const [sumRes, logRes] = await Promise.all([
        fetchStaffDashboardSummary(daysNum),
        supabase
          .from('activity_logs')
          .select('*')
          .eq('actor_id', user.id)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .limit(200),
      ])
      if (logRes.error) throw logRes.error
      setSummary(sumRes)
      setLogs(logRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load work history and report.'))
    } finally {
      setLoading(false)
    }
  }, [days, user?.id])

  useEffect(() => {
    void loadReport()
  }, [loadReport])

  const filteredLogs = logs.filter((l) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      l.action.toLowerCase().includes(q) ||
      l.entity_type.toLowerCase().includes(q) ||
      (l.entity_id || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp (IST)',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'action',
      label: 'Action',
      render: (r) => <Badge tone="brand">{r.action}</Badge>,
    },
    {
      key: 'entity',
      label: 'Record',
      render: (r) => (
        <span className="font-mono text-xs">
          {r.entity_type} {r.entity_id ? `#${String(r.entity_id).slice(0, 8)}` : ''}
        </span>
      ),
    },
    {
      key: 'after_data',
      label: 'Safe Change Details',
      render: (r) => (
        <pre className="max-w-md overflow-x-auto font-mono text-[11px] text-[var(--color-text-secondary)]">
          {r.after_data ? JSON.stringify(r.after_data) : '—'}
        </pre>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Work History & Operational Summary"
        subtitle="Calculated directly from immutable PostgreSQL activity logs, task history, order transitions, and stock movements."
        actions={
          <Select aria-label="Reporting period" value={days} onChange={(e) => setDays(e.target.value)} className="w-auto min-w-40">
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
            <option value="365">Last 365 Days</option>
          </Select>
        }
      />

      {error && <ErrorState description={error} onRetry={loadReport} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={CheckCircle2} label="Tasks Completed" value={summary?.tasks_completed ?? 0} hint={`${summary?.tasks_pending ?? 0} pending · ${summary?.tasks_overdue ?? 0} overdue`} />
        <StatCard icon={ShoppingBag} label="Order Updates" value={summary?.orders_updated_by_me ?? 0} hint="Status transitions recorded" />
        <StatCard icon={Boxes} label="Stock Adjustments" value={summary?.inventory_adjustments_by_me ?? 0} hint="Atomic ledger entries" />
        <StatCard icon={Truck} label="Deliveries Handled" value={summary?.deliveries_handled_by_me ?? 0} hint="Shipment records updated" />
        <StatCard icon={Headphones} label="Tickets Resolved" value={summary?.support_tickets_resolved_by_me ?? 0} hint={`${summary?.support_tickets_assigned ?? 0} active assigned`} />
      </div>

      <Card className="p-4 text-xs text-[var(--color-text-secondary)]">
        <strong className="text-[var(--color-text-primary)]">How metrics are calculated:</strong>{' '}
        Reporting window covers{' '}
        <strong>{summary?.period_start ? formatDate(summary.period_start) : `last ${days} days`}</strong>{' '}
        to today. Counts strictly reflect database rows where <code className="font-mono">actor_id</code>{' '}
        or <code className="font-mono">assigned_to</code> equals your authenticated user ID (audit logs
        are immutable and cannot be edited or deleted).
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Activity className="h-4 w-4 text-[var(--color-brand-primary)]" />
            My Activity Log ({filteredLogs.length})
          </h2>
          <SearchInput value={search} onChange={setSearch} placeholder="Filter action or entity…" />
        </div>
        <DataTable
          columns={columns}
          rows={filteredLogs}
          loading={loading}
          emptyTitle="No recorded actions in this period"
          emptyDescription="Operational changes you perform in Orders, Products, Inventory, Tasks, or Delivery appear here."
        />
      </div>
    </div>
  )
}
