import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, UserCog } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Field, Input, SearchInput, Select, Textarea, ToggleSwitch } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatDateTime, formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function CustomersPage() {
  const navigate = useNavigate()
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canUpdate = hasPermission('customers.update')
  const canManageStaff = hasPermission('staff.manage')

  const [rows, setRows] = useState([])
  const [staffMap, setStaffMap] = useState({})
  const [roles, setRoles] = useState([])
  const [accountFilter, setAccountFilter] = useState('customers') // 'customers' | 'all' | 'staff'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [togglingId, setTogglingId] = useState('')

  const [selected, setSelected] = useState(null)
  const [custOrders, setCustOrders] = useState([])
  const [custAddresses, setCustAddresses] = useState([])
  const [statusInput, setStatusInput] = useState('active')
  const [notesInput, setNotesInput] = useState('')
  const [saving, setSaving] = useState(false)

  // Quick Role Assign Modal
  const [roleTarget, setRoleTarget] = useState(null)
  const [roleCode, setRoleCode] = useState('order_manager')
  const [roleDept, setRoleDept] = useState('')
  const [roleActive, setRoleActive] = useState(true)
  const [savingRole, setSavingRole] = useState(false)

  const loadCustomers = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const profQuery = supabase.from('user_profiles').select('*').order('created_at', { ascending: false })
      const [profRes, staffRes, roleRes] = await Promise.all([
        canManageStaff ? profQuery : profQuery.eq('is_customer', true),
        canManageStaff
          ? supabase.from('staff_members').select('*, staff_roles(display_name)')
          : Promise.resolve({ data: [] }),
        canManageStaff ? supabase.from('staff_roles').select('*').order('code') : Promise.resolve({ data: [] }),
      ])
      if (profRes.error) throw profRes.error
      const nextMap = {}
      for (const sm of staffRes.data || []) {
        nextMap[sm.user_id] = sm
      }
      setStaffMap(nextMap)
      setRoles(roleRes.data || [])
      setRows(profRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load customers.'))
    } finally {
      setLoading(false)
    }
  }, [canManageStaff])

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

  const openRoleModal = (account) => {
    const existing = staffMap[account.id]
    setRoleTarget(account)
    setRoleCode(existing?.role_code || 'order_manager')
    setRoleDept(existing?.department || '')
    setRoleActive(existing ? Boolean(existing.is_active) : true)
  }

  const handleToggleRoleAccess = async (account, nextActive) => {
    if (account.id === user?.id) {
      toast.error('You cannot disable your own Super Admin access.')
      return
    }
    const existing = staffMap[account.id]
    if (!existing) {
      openRoleModal(account)
      return
    }
    setTogglingId(account.id)
    try {
      const { error: stfErr } = await supabase
        .from('staff_members')
        .update({ is_active: nextActive, assigned_by: user?.id || null })
        .eq('user_id', account.id)
      if (stfErr) throw stfErr

      await supabase
        .from('user_profiles')
        .update({ is_customer: !nextActive })
        .eq('id', account.id)

      await logAdminActivity(
        'staff.role_toggled',
        'staff_member',
        account.id,
        { is_active: existing.is_active },
        { is_active: nextActive, role_code: existing.role_code },
      )
      toast.success(
        nextActive
          ? `${account.full_name || account.email} enabled as ${existing.staff_roles?.display_name || existing.role_code}.`
          : `${account.full_name || account.email} switched back to Customer only.`,
      )
      await loadCustomers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not toggle staff role.'))
    } finally {
      setTogglingId('')
    }
  }

  const handleRoleDropdownChange = async (account, nextRoleCode) => {
    if (account.id === user?.id) {
      toast.error('You cannot change your own Super Admin role.')
      return
    }
    const existing = staffMap[account.id]
    setTogglingId(account.id)
    try {
      if (!nextRoleCode) {
        if (existing) {
          const { error: err } = await supabase
            .from('staff_members')
            .update({ is_active: false, assigned_by: user?.id || null })
            .eq('user_id', account.id)
          if (err) throw err
        }
        await supabase.from('user_profiles').update({ is_customer: true }).eq('id', account.id)
        await logAdminActivity('staff.role_removed', 'staff_member', account.id, existing || null, { is_active: false })
        toast.success(`${account.full_name || account.email} is now a Customer only.`)
      } else {
        const payload = {
          user_id: account.id,
          role_code: nextRoleCode,
          is_active: true,
          assigned_by: user?.id || null,
        }
        if (existing) {
          const { error: err } = await supabase
            .from('staff_members')
            .update(payload)
            .eq('user_id', account.id)
          if (err) throw err
        } else {
          const { error: err } = await supabase.from('staff_members').insert(payload)
          if (err) throw err
        }
        await supabase.from('user_profiles').update({ is_customer: false }).eq('id', account.id)
        await logAdminActivity(existing ? 'staff.updated' : 'staff.assigned', 'staff_member', account.id, existing || null, payload)
        const label = roles.find((x) => x.code === nextRoleCode)?.display_name || nextRoleCode
        toast.success(`${account.full_name || account.email} assigned as ${label}.`)
      }
      await loadCustomers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update role.'))
    } finally {
      setTogglingId('')
    }
  }

  const handleSaveRoleModal = async (e) => {
    e.preventDefault()
    if (!roleTarget) return
    if (roleTarget.id === user?.id && (!roleActive || roleCode !== 'super_admin')) {
      toast.error('You cannot deactivate or demote your own Super Admin account.')
      return
    }
    setSavingRole(true)
    try {
      const existing = staffMap[roleTarget.id]
      const payload = {
        user_id: roleTarget.id,
        role_code: roleCode,
        is_active: Boolean(roleActive),
        department: roleDept.trim() || null,
        assigned_by: user?.id || null,
      }
      if (existing) {
        const { error: err } = await supabase
          .from('staff_members')
          .update(payload)
          .eq('user_id', roleTarget.id)
        if (err) throw err
        await logAdminActivity('staff.updated', 'staff_member', roleTarget.id, existing, payload)
      } else {
        const { error: err } = await supabase.from('staff_members').insert(payload)
        if (err) throw err
        await logAdminActivity('staff.assigned', 'staff_member', roleTarget.id, null, payload)
      }

      await supabase
        .from('user_profiles')
        .update({ is_customer: !roleActive })
        .eq('id', roleTarget.id)

      toast.success(
        roleActive
          ? `Assigned "${roleCode}" to ${roleTarget.full_name || roleTarget.email}.`
          : `Saved role (inactive) — account remains Customer.`,
      )
      setRoleTarget(null)
      await loadCustomers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save role assignment.'))
    } finally {
      setSavingRole(false)
    }
  }

  const filtered = rows.filter((c) => {
    const staffRec = staffMap[c.id]
    if (canManageStaff) {
      if (accountFilter === 'customers' && !c.is_customer) return false
      if (accountFilter === 'staff' && !staffRec) return false
    }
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
    ...(canManageStaff
      ? [
          {
            key: 'role_toggle',
            label: 'Role Assign',
            render: (r) => {
              const sm = staffMap[r.id]
              const currentValue = sm?.is_active ? sm.role_code : ''
              const busy = togglingId === r.id
              return (
                <Select
                  aria-label={`Assign role for ${r.full_name || r.email}`}
                  value={currentValue}
                  disabled={busy || r.id === user?.id}
                  onChange={(e) => handleRoleDropdownChange(r, e.target.value)}
                  className="min-w-44 py-1 text-xs"
                >
                  <option value="">Customer (no staff role)</option>
                  {roles.map((role) => (
                    <option key={role.code} value={role.code}>
                      {role.display_name}
                    </option>
                  ))}
                </Select>
              )
            },
          },
        ]
      : []),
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
              onClick={() => openRoleModal(r)}
            >
              <UserCog className="h-3.5 w-3.5" aria-hidden="true" />
              {staffMap[r.id] ? 'Role' : 'Assign Role'}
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

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, or phone…" />
        <div className="flex flex-wrap items-center gap-2">
          {canManageStaff && (
            <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1">
              {[
                { id: 'customers', label: 'Customers' },
                { id: 'all', label: 'All Accounts' },
                { id: 'staff', label: 'Staff Assigned' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccountFilter(opt.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                    accountFilter === opt.id
                      ? 'bg-[var(--color-surface-solid)] text-[var(--color-brand-primary)] shadow-xs'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-[var(--color-text-muted)]">{filtered.length} shown</p>
        </div>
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

      {/* Quick Role Assign Modal */}
      <Modal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title={roleTarget ? `Role Assignment: ${roleTarget.full_name || roleTarget.email}` : ''}
        subtitle={roleTarget?.email}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRoleTarget(null)}>
              Cancel
            </Button>
            {staffMap[roleTarget?.id] && (
              <Button
                variant="ghost"
                onClick={() => {
                  const id = roleTarget.id
                  setRoleTarget(null)
                  navigate(`/admin/staff?assign=${id}`)
                }}
              >
                Advanced Permissions →
              </Button>
            )}
            <Button variant="primary" type="submit" form="cust-role-form" loading={savingRole}>
              Save Role
            </Button>
          </>
        }
      >
        {roleTarget && (
          <form id="cust-role-form" onSubmit={handleSaveRoleModal} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5">
              <div>
                <p className="text-xs font-bold text-[var(--color-text-primary)]">Staff Panel Access</p>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Turn ON to promote this user to staff; turn OFF to keep them as Customer only.
                </p>
              </div>
              <ToggleSwitch
                checked={roleActive}
                onChange={setRoleActive}
                disabled={roleTarget.id === user?.id}
                label={roleActive ? 'ON' : 'OFF'}
              />
            </div>

            <Field label="Staff Role" htmlFor="cust-role-code" required>
              <Select
                id="cust-role-code"
                value={roleCode}
                onChange={(e) => setRoleCode(e.target.value)}
              >
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.display_name} ({r.code})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Department (Optional)" htmlFor="cust-role-dept">
              <Input
                id="cust-role-dept"
                value={roleDept}
                onChange={(e) => setRoleDept(e.target.value)}
                placeholder="e.g. Fulfillment, Inventory, Support"
              />
            </Field>
          </form>
        )}
      </Modal>
    </div>
  )
}
