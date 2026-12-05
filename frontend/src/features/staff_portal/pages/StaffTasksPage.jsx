import { useCallback, useEffect, useState } from 'react'
import { CheckSquare, Eye } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Field, SearchInput, Select, Textarea } from '../../../components/ui/FormFields'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../hooks/useToast'
import { formatDate, formatDateTime } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { updateStaffTaskStatus } from '../services/staffService'

const PRIORITY_TONE = {
  low: 'neutral',
  medium: 'brand',
  high: 'warning',
  urgent: 'danger',
}

const STATUS_TONE = {
  pending: 'warning',
  in_progress: 'brand',
  completed: 'success',
  cancelled: 'danger',
}

export function StaffTasksPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canUpdateOwn = hasPermission('tasks.update_assigned')

  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [selected, setSelected] = useState(null)
  const [history, setHistory] = useState([])
  const [nextStatus, setNextStatus] = useState('in_progress')
  const [workNotes, setWorkNotes] = useState('')
  const [updating, setUpdating] = useState(false)

  const loadTasks = useCallback(async () => {
    if (!supabase || !user?.id) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('staff_tasks')
        .select('*')
        .eq('assigned_to', user.id)
        .order('created_at', { ascending: false })
      if (err) throw err
      setTasks(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load assigned tasks.'))
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void loadTasks()
  }, [loadTasks])

  const openTask = async (task) => {
    setSelected(task)
    setNextStatus(task.status === 'pending' ? 'in_progress' : task.status === 'in_progress' ? 'completed' : task.status)
    setWorkNotes(task.work_notes || '')
    const { data } = await supabase
      .from('staff_task_history')
      .select('*')
      .eq('task_id', task.id)
      .order('created_at', { ascending: false })
    setHistory(data || [])
  }

  const handleUpdate = async (e) => {
    e.preventDefault()
    if (!selected) return
    setUpdating(true)
    try {
      const updated = await updateStaffTaskStatus(selected.id, nextStatus, workNotes.trim())
      toast.success(`Task marked "${nextStatus.replace(/_/g, ' ')}".`)
      setSelected(updated)
      await loadTasks()
      await openTask(updated)
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update task status.'))
    } finally {
      setUpdating(false)
    }
  }

  const filtered = tasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      t.title.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      t.module.toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'title',
      label: 'Task',
      render: (r) => (
        <div>
          <p className="font-bold text-[var(--color-text-primary)]">{r.title}</p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Module: {r.module}
            {r.due_at ? ` · Due ${formatDate(r.due_at)}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      render: (r) => <Badge tone={PRIORITY_TONE[r.priority] || 'neutral'}>{r.priority}</Badge>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => openTask(r)}>
          <Eye className="h-3.5 w-3.5" />
          Manage
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="My Assigned Tasks"
        subtitle="Track operational assignments, log work notes, and update task completion status."
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search task title or module…" />
        <Select
          aria-label="Filter tasks by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-auto min-w-44"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadTasks}
        emptyTitle="No tasks assigned yet"
        emptyDescription="Tasks assigned by a Super Admin from Admin Panel will appear here."
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Task Detail'}
        subtitle={selected ? `${selected.module.toUpperCase()} · Assigned ${formatDateTime(selected.created_at)}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-5">
            {selected.description && (
              <div className="rounded-xl bg-[var(--color-surface-subtle)] p-4 text-sm text-[var(--color-text-secondary)]">
                {selected.description}
              </div>
            )}

            {canUpdateOwn ? (
              <form onSubmit={handleUpdate} className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
                <Field label="Update Task Progress" htmlFor="tsk-status">
                  <Select id="tsk-status" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </Select>
                </Field>
                <Field label="Work Notes" htmlFor="tsk-notes">
                  <Textarea
                    id="tsk-notes"
                    rows={2}
                    value={workNotes}
                    onChange={(e) => setWorkNotes(e.target.value)}
                    placeholder="Record actions completed or blockers encountered…"
                  />
                </Field>
                <Button type="submit" variant="primary" size="sm" loading={updating}>
                  <CheckSquare className="h-4 w-4" />
                  Save Task Progress
                </Button>
              </form>
            ) : (
              <p className="text-xs text-[var(--color-warning)]">
                You have read-only task view access (`tasks.update_assigned` not granted).
              </p>
            )}

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-[var(--color-text-muted)]">
                Task History ({history.length})
              </h3>
              {history.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No history entries yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {history.map((h) => (
                    <li key={h.id} className="rounded-lg border border-[var(--color-border)] p-2.5">
                      <div className="flex justify-between font-semibold">
                        <span>{h.from_status ? `${h.from_status} → ${h.to_status}` : `Assigned (${h.to_status})`}</span>
                        <span className="text-[var(--color-text-muted)]">{formatDateTime(h.created_at)}</span>
                      </div>
                      {h.note && <p className="mt-1 text-[var(--color-text-secondary)]">{h.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
