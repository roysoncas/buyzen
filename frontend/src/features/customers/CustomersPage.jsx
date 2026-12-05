import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, UserCog } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Field, SearchInput, Select, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatDateTime, formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function CustomersPage() {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canUpdate = hasPermission('customers.update')
  const canManageStaff = hasPermission('staff.manage')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const [selected, setSelected] = useState(null)
  const [custOrders, setCustOrders] = useState([])
  const [custAddresses, setCustAddresses] = useState([])
  const [statusInput, setStatusInput] = useState('active')
  const [notesInput, setNotesInput] = useState('')
  const [saving, setSaving] = useState(false)

  const loadCustomers = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('is_customer', true)
        .order('created_at', { ascending: false })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load customers.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCustomers()
  }, [loadCustomers])

  const openDetail = async (customer) => {
    setSelected(customer)
    setStatusInput(customer.account_status || 'active')
    setNotesInput(customer.admin_notes || '')
    const [ordRes, addrRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, order_number, order_status, payment_status, grand_total, placed_at')
        .eq('customer_id', customer.id)
        .order('placed_at', { ascending: false }),
      supabase.from('customer_addresses').select('*').eq('user_id', customer.id),
    ])
    setCustOrders(ordRes.data || [])
    setCustAddresses(addrRes.data || [])
  }

  const handleSaveStatus = async (e) => {
    e.preventDefault()
    if (!selected) return
    setSaving(true)
    try {
      const patch = {
        account_status: statusInput,
        admin_notes: notesInput.trim() || null,
      }
      const { error: err } = await supabase
        .from('user_profiles')
        .update(patch)
        .eq('id', selected.id)
      if (err) throw err
      await logAdminActivity(
        'customer.updated',
        'user_profile',
        selected.id,
        { account_status: selected.account_status },
        patch,
      )
      toast.success('Customer account updated.')
      setSelected(null)
      await loadCustomers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update customer profile.'))
    } finally {
      setSaving(false)
    }
  }

  const filtered = rows.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (c.full_name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'name',
      label: 'Customer',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">{r.full_name || 'Unnamed'}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{r.email}</p>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', render: (r) => r.phone || '—' },
    {
      key: 'account_status',
      label: 'Status',
      render: (r) => (
        <Badge
          tone={
            r.account_status === 'active'
              ? 'success'
              : r.account_status === 'suspended'
                ? 'warning'
                : 'danger'
          }
        >
          {r.account_status}
        </Badge>
      ),
    },
    {
      key: 'created_at',
      label: 'Joined',
      render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDate(r.created_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          {canManageStaff && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/admin/staff?assign=${r.id}`)}
            >
              <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
              Assign Role
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => openDetail(r)}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            View
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Search customer profiles linked to Supabase Auth, inspect order history, and manage account status."
      />

      <div className="mb-4 flex items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, or phone…" />
        <p className="text-xs text-[var(--color-text-muted)]">{filtered.length} customers</p>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadCustomers}
        emptyTitle="No customers registered yet"
        emptyDescription="Customer accounts created via Supabase Auth will appear here once the customer storefront launches in a later phase."
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? selected.full_name || selected.email : ''}
        subtitle={selected ? `${selected.email} · Joined ${formatDate(selected.created_at)}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-5">
            {canUpdate && (
              <Card className="bg-[var(--color-surface-subtle)] p-4">
                <form onSubmit={handleSaveStatus} className="space-y-3">
                  <Field label="Account Status" htmlFor="cust-status">
                    <Select
                      id="cust-status"
                      value={statusInput}
                      onChange={(e) => setStatusInput(e.target.value)}
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="deactivated">Deactivated</option>
                    </Select>
                  </Field>
                  <Field label="Admin / Support Notes" htmlFor="cust-notes">
                    <Textarea
                      id="cust-notes"
                      rows={2}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                    />
                  </Field>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" loading={saving}>
                      Save Controls
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            <Card className="p-4">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--color-text-secondary)] uppercase">
                Order History ({custOrders.length})
              </h3>
              {custOrders.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No orders placed yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--color-border)] text-xs">
                  {custOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-mono font-bold">{o.order_number}</p>
                        <p className="text-[var(--color-text-muted)]">{formatDateTime(o.placed_at)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{formatINR(o.grand_total)}</p>
                        <Badge tone="neutral">{o.order_status}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-4">
              <h3 className="mb-2 text-xs font-bold tracking-wide text-[var(--color-text-secondary)] uppercase">
                Saved Addresses ({custAddresses.length})
              </h3>
              {custAddresses.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">No saved addresses.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {custAddresses.map((a) => (
                    <li key={a.id} className="rounded-lg border border-[var(--color-border)] p-2.5">
                      <p className="font-semibold">
                        {a.label} — {a.recipient_name} ({a.phone})
                      </p>
                      <p className="text-[var(--color-text-secondary)]">
                        {[a.address_line1, a.address_line2, a.city, a.state, a.pincode]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  )
}
