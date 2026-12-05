import { useCallback, useEffect, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { SearchInput } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatDateTime } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function NotificationsPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState('notifications')
  const [notifications, setNotifications] = useState([])
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const loadData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [notifRes, logRes] = await Promise.all([
        supabase
          .from('admin_notifications')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('activity_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150),
      ])
      if (notifRes.error) throw notifRes.error
      if (logRes.error) throw logRes.error
      setNotifications(notifRes.data || [])
      setLogs(logRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load notifications and logs.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const markRead = async (item) => {
    const { error: err } = await supabase
      .from('admin_notifications')
      .update({ is_read: true, read_by: user?.id || null, read_at: new Date().toISOString() })
      .eq('id', item.id)
    if (err) {
      toast.error(formatSupabaseError(err, 'Failed to mark notification read.'))
    } else {
      await loadData()
    }
  }

  const markAllRead = async () => {
    const { error: err } = await supabase
      .from('admin_notifications')
      .update({ is_read: true, read_by: user?.id || null, read_at: new Date().toISOString() })
      .eq('is_read', false)
    if (err) {
      toast.error(formatSupabaseError(err, 'Could not mark all notifications read.'))
    } else {
      toast.success('All notifications marked as read.')
      await loadData()
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length

  const notifColumns = [
    {
      key: 'title',
      label: 'Notification',
      render: (r) => (
        <div>
          <p className={`text-sm ${r.is_read ? 'font-medium text-[var(--color-text-secondary)]' : 'font-bold text-[var(--color-text-primary)]'}`}>
            {r.title}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">{r.message}</p>
        </div>
      ),
    },
    {
      key: 'severity',
      label: 'Category & Severity',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={r.severity === 'critical' ? 'danger' : r.severity === 'warning' ? 'warning' : 'brand'}>
            {r.severity}
          </Badge>
          <Badge tone="neutral">{r.category.replace(/_/g, ' ')}</Badge>
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Time (IST)',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'State',
      align: 'right',
      render: (r) =>
        r.is_read ? (
          <span className="text-xs text-[var(--color-text-muted)]">Read</span>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => markRead(r)}>
            Mark read
          </Button>
        ),
    },
  ]

  const logColumns = [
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
      label: 'Entity',
      render: (r) => (
        <span className="font-mono text-xs text-[var(--color-text-primary)]">
          {r.entity_type} {r.entity_id ? `#${String(r.entity_id).slice(0, 8)}` : ''}
        </span>
      ),
    },
    {
      key: 'after_data',
      label: 'Safe Change Metadata',
      render: (r) => (
        <pre className="max-w-md overflow-x-auto font-mono text-[11px] text-[var(--color-text-secondary)]">
          {r.after_data ? JSON.stringify(r.after_data) : '—'}
        </pre>
      ),
    },
  ]

  const filteredNotifs = notifications.filter((n) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)
  })

  const filteredLogs = logs.filter((l) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return l.action.toLowerCase().includes(q) || l.entity_type.toLowerCase().includes(q)
  })

  return (
    <div>
      <PageHeader
        title="Notifications & Activity Logs"
        subtitle="Real-time low-stock/out-of-stock alerts, order events, and immutable admin audit history (passwords and tokens are never logged)."
        actions={
          tab === 'notifications' &&
          unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark All Read ({unreadCount})
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            variant={tab === 'notifications' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('notifications')}
          >
            Notifications ({notifications.length} · {unreadCount} unread)
          </Button>
          <Button
            variant={tab === 'logs' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('logs')}
          >
            Activity Audit Log ({logs.length})
          </Button>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="Filter alerts or actions…" />
      </div>

      {tab === 'notifications' ? (
        <DataTable
          columns={notifColumns}
          rows={filteredNotifs}
          loading={loading}
          error={error}
          onRetry={loadData}
          emptyTitle={search.trim() ? 'No matching notifications' : 'No notifications yet'}
          emptyDescription={
            search.trim()
              ? 'Try clearing your search filter.'
              : 'Low-stock alerts, out-of-stock warnings, and order status updates will appear here automatically.'
          }
          emptyAction={
            !search.trim() && logs.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={() => setTab('logs')}>
                View Activity Audit Log ({logs.length})
              </Button>
            ) : null
          }
        />
      ) : (
        <DataTable
          columns={logColumns}
          rows={filteredLogs}
          loading={loading}
          error={error}
          onRetry={loadData}
          emptyTitle="No activity recorded yet"
          emptyDescription="Admin create, update, archive, stock adjustment, and order status actions are audited here."
        />
      )}
    </div>
  )
}
