import { useCallback, useEffect, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Checkbox, Field, SearchInput, Select, Textarea } from '../../../components/ui/FormFields'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../hooks/useToast'
import { formatDateTime, formatINR, logAdminActivity } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'

function maskEmail(email) {
  if (!email || !email.includes('@')) return 'Hidden'
  const [name, domain] = email.split('@')
  if (name.length <= 2) return `${name[0] || '*'}*@${domain}`
  return `${name.slice(0, 2)}***@${domain}`
}

export function StaffSupportPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canManage = hasPermission('support.manage')

  const [tickets, setTickets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [selected, setSelected] = useState(null)
  const [notes, setNotes] = useState([])
  const [noteText, setNoteText] = useState('')
  const [isInternal, setIsInternal] = useState(true)
  const [nextStatus, setNextStatus] = useState('in_progress')
  const [saving, setSaving] = useState(false)

  const loadTickets = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('support_tickets')
        .select('*, orders(order_number, order_status, grand_total)')
        .order('created_at', { ascending: false })
      if (err) throw err
      const rawTickets = data || []
      const customerIds = Array.from(new Set(rawTickets.map((t) => t.customer_id).filter(Boolean)))
      const profileById = new Map()
      if (customerIds.length > 0) {
        const { data: profData } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', customerIds)
        for (const p of profData || []) profileById.set(p.id, p)
      }
      setTickets(
        rawTickets.map((t) => ({
          ...t,
          user_profiles: profileById.get(t.customer_id) || null,
        }))
      )
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load support tickets.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTickets()
  }, [loadTickets])

  const openTicket = async (t) => {
    setSelected(t)
    setNextStatus(t.status)
    setNoteText('')
    const { data } = await supabase
      .from('support_ticket_notes')
      .select('*')
      .eq('ticket_id', t.id)
      .order('created_at', { ascending: true })
    setNotes(data || [])
  }

  const handleUpdateTicket = async (e) => {
    e.preventDefault()
    if (!selected || !canManage) return
    setSaving(true)
    try {
      const patch = {
        status: nextStatus,
        assigned_to: selected.assigned_to || user?.id,
        resolved_at: ['resolved', 'closed'].includes(nextStatus) ? new Date().toISOString() : null,
      }
      const { error: err } = await supabase.from('support_tickets').update(patch).eq('id', selected.id)
      if (err) throw err

      if (noteText.trim().length >= 2) {
        const { error: nErr } = await supabase.from('support_ticket_notes').insert({
          ticket_id: selected.id,
          author_id: user.id,
          note: noteText.trim(),
          is_internal: Boolean(isInternal),
        })
        if (nErr) throw nErr
      }

      await logAdminActivity('support.ticket_updated', 'support_ticket', selected.id, { status: selected.status }, patch)
      toast.success(`Support ticket ${selected.ticket_number} updated.`)
      await loadTickets()
      await openTicket({ ...selected, ...patch })
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update support case.'))
    } finally {
      setSaving(false)
    }
  }

  const filtered = tickets.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      t.ticket_number.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      (t.orders?.order_number || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'ticket_number',
      label: 'Ticket',
      render: (r) => (
        <div>
          <p className="font-bold">{r.subject}</p>
          <p className="font-mono text-xs text-[var(--color-text-muted)]">
            {r.ticket_number} · {formatDateTime(r.created_at)}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer (Masked)',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold">{r.user_profiles?.full_name || 'Customer'}</p>
          <p className="text-[var(--color-text-muted)]">{maskEmail(r.user_profiles?.email)}</p>
        </div>
      ),
    },
    {
      key: 'order',
      label: 'Order Context',
      render: (r) =>
        r.orders ? (
          <span className="font-mono text-xs">
            {r.orders.order_number} ({formatINR(r.orders.grand_total)})
          </span>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">General</span>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.status === 'resolved' || r.status === 'closed' ? 'success' : r.status === 'open' ? 'warning' : 'brand'}>
          {r.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => openTicket(r)}>
          <MessageSquare className="h-3.5 w-3.5" />
          Handle Case
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Support Cases"
        subtitle="Manage customer requests while protecting customer privacy. Internal staff notes never appear on the public storefront."
      />

      <div className="flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search ticket #, subject, order #…" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-44">
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting_customer">Waiting Customer</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadTickets}
        emptyTitle="No support tickets yet"
        emptyDescription="Customer tickets submitted from /support appear here automatically."
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.ticket_number}: ${selected.subject}` : ''}
        subtitle={selected ? `${selected.user_profiles?.full_name || 'Customer'} (${maskEmail(selected.user_profiles?.email)})` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            <Card className="p-4 text-sm text-[var(--color-text-secondary)]">
              {selected.description}
            </Card>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase text-[var(--color-text-muted)]">
                Case Notes ({notes.length})
              </h3>
              {notes.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No replies or internal notes yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {notes.map((n) => (
                    <li
                      key={n.id}
                      className={`rounded-xl border p-3 ${
                        n.is_internal
                          ? 'border-amber-400/40 bg-amber-500/10'
                          : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Badge tone={n.is_internal ? 'warning' : 'brand'}>
                          {n.is_internal ? 'Internal Note (Hidden from Customer)' : 'Customer Reply'}
                        </Badge>
                        <span className="text-[10px] text-[var(--color-text-muted)]">
                          {formatDateTime(n.created_at)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[var(--color-text-primary)]">{n.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canManage && (
              <form onSubmit={handleUpdateTicket} className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
                <Field label="Case Status" htmlFor="sup-stat">
                  <Select id="sup-stat" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting_customer">Waiting Customer</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </Select>
                </Field>
                <Field label="Add Note or Customer Reply" htmlFor="sup-note">
                  <Textarea
                    id="sup-note"
                    rows={2}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Write internal observation or response to customer…"
                  />
                </Field>
                <Checkbox
                  id="sup-internal"
                  label="Internal staff note only (check to hide from customer)"
                  checked={isInternal}
                  onChange={setIsInternal}
                />
                <Button type="submit" variant="primary" size="sm" loading={saving}>
                  <Send className="h-3.5 w-3.5" />
                  Save Case Update
                </Button>
              </form>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
