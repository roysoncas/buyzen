import { useCallback, useEffect, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { SearchInput } from '../../../components/ui/FormFields'
import { useToast } from '../../../hooks/useToast'
import { formatDateTime } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'

export function StaffNotificationsPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const loadNotifications = useCallback(async () => {
    if (!supabase || !user?.id) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('staff_notifications')
        .select('*')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100)
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load staff notifications.'))
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void loadNotifications()
  }, [loadNotifications])

  const markRead = async (item) => {
    const { error: err } = await supabase
      .from('staff_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', item.id)
      .eq('recipient_id', user.id)
    if (err) toast.error(formatSupabaseError(err, 'Could not mark read.'))
    else await loadNotifications()
  }

  const markAllRead = async () => {
    const { error: err } = await supabase
      .from('staff_notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('recipient_id', user.id)
      .eq('is_read', false)
    if (err) toast.error(formatSupabaseError(err, 'Could not mark all read.'))
    else {
      toast.success('All personal notifications marked as read.')
      await loadNotifications()
    }
  }

  const unreadCount = rows.filter((n) => !n.is_read).length
  const filtered = rows.filter((n) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)
  })

  const columns = [
    {
      key: 'title',
      label: 'Notification',
      render: (r) => (
        <div>
          <p className={r.is_read ? 'text-sm font-medium' : 'text-sm font-bold text-[var(--color-text-primary)]'}>
            {r.title}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">{r.message}</p>
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={r.severity === 'critical' ? 'danger' : r.severity === 'warning' ? 'warning' : 'brand'}>
            {r.severity}
          </Badge>
          <Badge tone="neutral">{r.category.replace(/_/g, ' ')}</Badge>
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Timestamp (IST)',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Status',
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Notifications"
        subtitle="Alerts targeted specifically to your staff account (tasks, orders, support assignments, and permission updates)."
        actions={
          unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" />
              Mark All Read ({unreadCount})
            </Button>
          )
        }
      />

      <SearchInput value={search} onChange={setSearch} placeholder="Search notifications…" />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadNotifications}
        emptyTitle="No notifications yet"
        emptyDescription="When tasks, orders, or permission updates target your account, alerts appear here."
      />
    </div>
  )
}
