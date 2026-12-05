import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity, CheckSquare, Plus, Shield, Sliders, UserPlus } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select, Textarea, ToggleSwitch } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatDateTime, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import {
  adminAssignStaffTask,
  adminFetchStaffPerformance,
  adminManageStaffOverride,
} from '../staff_portal/services/staffService'

const ADMIN_LOCKED_PERMS = new Set([
  'staff.manage',
  'staff.monitor',
  'tasks.manage',
  'settings.write',
  'taxes.write',
  'orders.override',
])

export function StaffPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, isSuperAdmin } = useAuth()
  const toast = useToast()

  const [tab, setTab] = useState('directory') // 'directory' | 'tasks' | 'monitor'
  const [staffRows, setStaffRows] = useState([])
  const [roles, setRoles] = useState([])
  const [allPermissions, setAllPermissions] = useState([])
  const [rolePerms, setRolePerms] = useState([])
  const [overrides, setOverrides] = useState([])
  const [profiles, setProfiles] = useState([])
  const [tasks, setTasks] = useState([])
  const [perfRows, setPerfRows] = useState([])
  const [staffLogs, setStaffLogs] = useState([])
  const [monitorDays, setMonitorDays] = useState('30')
  const [logActorFilter, setLogActorFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Role assignment modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [userId, setUserId] = useState('')
  const [roleCode, setRoleCode] = useState('product_manager')
  const [department, setDepartment] = useState('')
  const [staffCode, setStaffCode] = useState('')
  const [hiredAt, setHiredAt] = useState('')
  const [notes, setNotes] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  // Individual permissions modal
  const [permTarget, setPermTarget] = useState(null)
  const [overrideReason, setOverrideReason] = useState('')
  const [savingOverride, setSavingOverride] = useState('')

  // Assign task modal
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDesc, setTaskDesc] = useState('')
  const [taskPriority, setTaskPriority] = useState('medium')
  const [taskModule, setTaskModule] = useState('general')
  const [taskAssignee, setTaskAssignee] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [savingTask, setSavingTask] = useState(false)

  const loadData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [staffRes, roleRes, allPermRes, permRes, ovRes, profRes, taskRes, perfRes, logRes] =
        await Promise.all([
          supabase
            .from('staff_members')
            .select('*, staff_roles(display_name)')
            .order('created_at', { ascending: true }),
          supabase.from('staff_roles').select('*').order('code'),
          supabase.from('staff_permissions').select('*').order('module').order('code'),
          supabase.from('role_permissions').select('role_code, permission_code'),
          supabase.from('staff_permission_overrides').select('*'),
          supabase.from('user_profiles').select('id, email, full_name').order('email'),
          supabase.from('staff_tasks').select('*').order('created_at', { ascending: false }).limit(100),
          adminFetchStaffPerformance(Number(monitorDays) || 30).catch(() => []),
          supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(120),
        ])
      if (staffRes.error) throw staffRes.error
      const profileList = profRes.error ? [] : profRes.data || []
      const profileById = new Map(profileList.map((p) => [p.id, p]))
      setStaffRows(
        (staffRes.data || []).map((row) => ({
          ...row,
          user_profiles: profileById.get(row.user_id) || null,
        }))
      )
      setRoles(roleRes.data || [])
      setAllPermissions(allPermRes.data || [])
      setRolePerms(permRes.data || [])
      setOverrides(ovRes.error ? [] : ovRes.data || [])
      setProfiles(profileList)
      setTasks(taskRes.error ? [] : taskRes.data || [])
      setPerfRows(perfRes || [])
      setStaffLogs(logRes.error ? [] : logRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load staff directory.'))
    } finally {
      setLoading(false)
    }
  }, [monitorDays])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    const assignUserId = searchParams.get('assign')
    if (!assignUserId || loading || !isSuperAdmin) return
    const existing = staffRows.find((s) => s.user_id === assignUserId)
    if (existing) {
      setEditing(existing)
      setUserId(existing.user_id)
      setRoleCode(existing.role_code)
      setDepartment(existing.department || '')
      setStaffCode(existing.staff_code || '')
      setHiredAt(existing.hired_at || '')
      setNotes(existing.notes || '')
      setIsActive(Boolean(existing.is_active))
      setModalOpen(true)
    } else if (profiles.some((p) => p.id === assignUserId)) {
      setEditing(null)
      setUserId(assignUserId)
      setRoleCode('order_manager')
      setDepartment('')
      setStaffCode('')
      setHiredAt('')
      setNotes('')
      setIsActive(true)
      setModalOpen(true)
    }
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams, loading, isSuperAdmin, staffRows, profiles])

  const openAssign = () => {
    setEditing(null)
    setUserId('')
    setRoleCode('product_manager')
    setDepartment('')
    setStaffCode('')
    setHiredAt('')
    setNotes('')
    setIsActive(true)
    setModalOpen(true)
  }

  const openEdit = (member) => {
    setEditing(member)
    setUserId(member.user_id)
    setRoleCode(member.role_code)
    setDepartment(member.department || '')
    setStaffCode(member.staff_code || '')
    setHiredAt(member.hired_at || '')
    setNotes(member.notes || '')
    setIsActive(Boolean(member.is_active))
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!userId.trim()) {
      toast.error('Select an existing Supabase Auth user profile.')
      return
    }
    if (editing && editing.user_id === user?.id && (!isActive || roleCode !== 'super_admin')) {
      toast.error('You cannot deactivate or demote your own Super Admin account from this screen.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        user_id: userId.trim(),
        role_code: roleCode,
        is_active: Boolean(isActive),
        department: department.trim() || null,
        staff_code: staffCode.trim() || null,
        hired_at: hiredAt || null,
        notes: notes.trim() || null,
        assigned_by: user?.id || null,
      }

      if (editing) {
        const { error: err } = await supabase.from('staff_members').update(payload).eq('user_id', editing.user_id)
        if (err) throw err
        await logAdminActivity('staff.updated', 'staff_member', editing.user_id, editing, payload)
        toast.success('Staff role updated.')
      } else {
        const { error: err } = await supabase.from('staff_members').insert(payload)
        if (err) throw err
        await supabase.from('user_profiles').update({ is_customer: false }).eq('id', payload.user_id)
        await logAdminActivity('staff.assigned', 'staff_member', payload.user_id, null, payload)
        toast.success('Staff role assigned.')
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save staff assignment.'))
    } finally {
      setSaving(false)
    }
  }

  const handleSetOverride = async (permissionCode, effect) => {
    if (!permTarget) return
    setSavingOverride(permissionCode)
    try {
      await adminManageStaffOverride({
        userId: permTarget.user_id,
        permissionCode,
        effect,
        reason: overrideReason.trim(),
      })
      toast.success(`Set ${permissionCode} -> ${effect}.`)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Override update failed.'))
    } finally {
      setSavingOverride('')
    }
  }

  const handleAssignTask = async (e) => {
    e.preventDefault()
    if (taskTitle.trim().length < 3 || !taskAssignee) {
      toast.error('Task title (3+ chars) and assignee are required.')
      return
    }
    setSavingTask(true)
    try {
      await adminAssignStaffTask({
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        priority: taskPriority,
        module: taskModule,
        relatedEntityId: null,
        assignedTo: taskAssignee,
        dueAt: taskDue || null,
      })
      toast.success('Task assigned and staff notified.')
      setTaskModalOpen(false)
      setTaskTitle('')
      setTaskDesc('')
      setTaskDue('')
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not assign task.'))
    } finally {
      setSavingTask(false)
    }
  }

  const existingStaffIds = new Set(staffRows.map((s) => s.user_id))
  const assignableUsers = profiles.filter((p) => !existingStaffIds.has(p.id))
  const profileById = new Map(profiles.map((p) => [p.id, p]))

  const handleQuickToggleStaff = async (member, nextActive) => {
    if (member.user_id === user?.id && !nextActive) {
      toast.error('You cannot deactivate your own Super Admin account.')
      return
    }
    try {
      const { error: err } = await supabase
        .from('staff_members')
        .update({ is_active: nextActive, assigned_by: user?.id || null })
        .eq('user_id', member.user_id)
      if (err) throw err
      await supabase.from('user_profiles').update({ is_customer: !nextActive }).eq('id', member.user_id)
      await logAdminActivity('staff.updated', 'staff_member', member.user_id, { is_active: member.is_active }, { is_active: nextActive })
      toast.success(`${member.user_profiles?.full_name || 'Staff member'} ${nextActive ? 'activated' : 'deactivated'}.`)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not toggle staff status.'))
    }
  }

  const columns = [
    {
      key: 'user',
      label: 'Staff Member',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">
            {r.user_profiles?.full_name || 'Staff User'}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            {r.user_profiles?.email || r.user_id}
            {r.staff_code ? ` · ${r.staff_code}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Assigned Role',
      render: (r) => {
        const ovCount = overrides.filter((o) => o.user_id === r.user_id).length
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={r.role_code === 'super_admin' ? 'brand' : 'neutral'}>
              {r.staff_roles?.display_name || r.role_code}
            </Badge>
            {ovCount > 0 && <Badge tone="warning">{ovCount} overrides</Badge>}
          </div>
        )
      },
    },
    { key: 'department', label: 'Department', render: (r) => r.department || '—' },
    {
      key: 'is_active',
      label: 'Status Toggle',
      render: (r) => (
        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <ToggleSwitch
              checked={Boolean(r.is_active)}
              disabled={r.user_id === user?.id}
              ariaLabel={`Toggle active status for ${r.user_profiles?.full_name || r.user_id}`}
              onChange={(next) => handleQuickToggleStaff(r, next)}
            />
          )}
          <Badge tone={r.is_active ? 'success' : 'danger'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) =>
        isSuperAdmin ? (
          <div className="flex justify-end gap-1.5">
            {r.role_code !== 'super_admin' && (
              <Button variant="secondary" size="sm" onClick={() => setPermTarget(r)}>
                <Sliders className="h-3.5 w-3.5" />
                Permissions
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
              Manage Role
            </Button>
          </div>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">Super Admin only</span>
        ),
    },
  ]

  const filteredLogs = staffLogs.filter((l) => logActorFilter === 'all' || l.actor_id === logActorFilter)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Management, Permissions & Monitoring"
        subtitle="Assign staff roles, configure individual grant/deny overrides, assign operational tasks, and review real activity reports."
        actions={
          isSuperAdmin && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setTaskAssignee(staffRows.find((s) => s.is_active)?.user_id || '')
                  setTaskModalOpen(true)
                }}
              >
                <Plus className="h-4 w-4" />
                Assign Task
              </Button>
              <Button variant="primary" onClick={openAssign}>
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Assign Staff Role
              </Button>
            </div>
          )
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'directory', label: `Staff & Permissions (${staffRows.length})`, icon: Shield },
          { key: 'tasks', label: `Assigned Tasks (${tasks.length})`, icon: CheckSquare },
          { key: 'monitor', label: 'Performance & Activity Logs', icon: Activity },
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

      {tab === 'directory' && (
        <>
          <DataTable
            columns={columns}
            rows={staffRows}
            loading={loading}
            error={error}
            onRetry={loadData}
            emptyTitle="No staff records found"
            emptyDescription="Create users in Supabase Dashboard -> Authentication -> Users, then assign their roles here."
          />

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <Shield className="h-5 w-5 text-[var(--color-brand-primary)]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
                Active Role-Permission Matrix (Enforced by PostgreSQL RLS)
              </h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {roles.map((role) => {
                const perms = rolePerms
                  .filter((rp) => rp.role_code === role.code)
                  .map((rp) => rp.permission_code)
                  .sort()
                return (
                  <div key={role.code} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{role.display_name}</p>
                      <Badge tone="brand">{perms.length} perms</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{role.description}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {perms.map((p) => (
                        <span key={p} className="rounded bg-[var(--color-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-text-secondary)]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      )}

      {tab === 'tasks' && (
        <DataTable
          columns={[
            {
              key: 'title',
              label: 'Task',
              render: (r) => (
                <div>
                  <p className="font-bold">{r.title}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    Assignee: {profileById.get(r.assigned_to)?.full_name || profileById.get(r.assigned_to)?.email || r.assigned_to} · Module: {r.module}
                  </p>
                </div>
              ),
            },
            {
              key: 'priority',
              label: 'Priority',
              render: (r) => <Badge tone={r.priority === 'urgent' || r.priority === 'high' ? 'danger' : 'brand'}>{r.priority}</Badge>,
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => <Badge tone={r.status === 'completed' ? 'success' : r.status === 'in_progress' ? 'brand' : 'warning'}>{r.status.replace(/_/g, ' ')}</Badge>,
            },
            {
              key: 'due_at',
              label: 'Due / Created',
              render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{r.due_at ? formatDate(r.due_at) : formatDate(r.created_at)}</span>,
            },
          ]}
          rows={tasks}
          loading={loading}
          emptyTitle="No staff tasks assigned yet"
          emptyDescription="Use the Assign Task button above to delegate work cleanly."
        />
      )}

      {tab === 'monitor' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold">Real Staff Operational Metrics (Last {monitorDays} Days)</h2>
            <Select value={monitorDays} onChange={(e) => setMonitorDays(e.target.value)} className="w-auto min-w-36">
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
            </Select>
          </div>

          <DataTable
            columns={[
              {
                key: 'full_name',
                label: 'Employee',
                render: (r) => (
                  <div>
                    <p className="font-bold">{r.full_name || r.email}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">{r.role_name}</p>
                  </div>
                ),
              },
              { key: 'tasks_completed', label: 'Tasks Done / Pending', render: (r) => `${r.tasks_completed} / ${r.tasks_pending}` },
              { key: 'orders_updated', label: 'Order Updates' },
              { key: 'stock_adjustments', label: 'Stock Adjustments' },
              { key: 'deliveries_handled', label: 'Deliveries' },
              { key: 'tickets_resolved', label: 'Tickets Resolved' },
              { key: 'activity_events', label: 'Audit Events' },
            ]}
            rows={perfRows}
            loading={loading}
            emptyTitle="No performance data yet"
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold">Staff Activity Log Feed ({filteredLogs.length})</h2>
              <Select value={logActorFilter} onChange={(e) => setLogActorFilter(e.target.value)} className="w-auto min-w-48">
                <option value="all">All Staff Members</option>
                {staffRows.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.user_profiles?.full_name || s.user_profiles?.email}
                  </option>
                ))}
              </Select>
            </div>
            <DataTable
              columns={[
                { key: 'created_at', label: 'Time (IST)', render: (r) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(r.created_at)}</span> },
                { key: 'actor', label: 'Staff', render: (r) => <span className="text-xs font-semibold">{profileById.get(r.actor_id)?.email || r.actor_id || 'System'}</span> },
                { key: 'action', label: 'Action', render: (r) => <Badge tone="brand">{r.action}</Badge> },
                { key: 'entity', label: 'Record', render: (r) => <span className="font-mono text-xs">{r.entity_type}</span> },
              ]}
              rows={filteredLogs}
              loading={loading}
            />
          </div>
        </div>
      )}

      {/* Assign / Manage Role Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Update Staff Role' : 'Assign Staff Role'}
        subtitle="Create the login account in Supabase Auth first; never store passwords in application tables."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="staff-form" loading={saving}>Save Role Assignment</Button>
          </>
        }
      >
        <form id="staff-form" onSubmit={handleSave} className="space-y-4">
          {!editing ? (
            <Field label="Supabase Auth User" htmlFor="stf-user" required>
              <Select id="stf-user" value={userId} onChange={(e) => setUserId(e.target.value)} required>
                <option value="">Select user…</option>
                {assignableUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.email} {u.full_name ? `(${u.full_name})` : ''}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Staff Account" htmlFor="stf-ro">
              <Input id="stf-ro" value={editing.user_profiles?.email || editing.user_id} disabled />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Role" htmlFor="stf-role" required>
              <Select id="stf-role" value={roleCode} onChange={(e) => setRoleCode(e.target.value)}>
                {roles.map((r) => (
                  <option key={r.code} value={r.code}>{r.display_name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Department" htmlFor="stf-dept">
              <Input id="stf-dept" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Operations" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee / Staff Code" htmlFor="stf-code">
              <Input id="stf-code" value={staffCode} onChange={(e) => setStaffCode(e.target.value)} placeholder="e.g. BZ-EMP-01" />
            </Field>
            <Field label="Joining Date" htmlFor="stf-hire">
              <Input id="stf-hire" type="date" value={hiredAt} onChange={(e) => setHiredAt(e.target.value)} />
            </Field>
          </div>
          <Field label="Notes" htmlFor="stf-notes">
            <Textarea id="stf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Checkbox id="stf-active" label="Staff access is active" checked={isActive} onChange={setIsActive} />
        </form>
      </Modal>

      {/* Individual Permission Overrides Modal */}
      <Modal
        open={Boolean(permTarget)}
        onClose={() => setPermTarget(null)}
        title={permTarget ? `Individual Permissions: ${permTarget.user_profiles?.full_name || permTarget.user_profiles?.email}` : ''}
        subtitle="Explicit Deny overrides Role Default. Admin-only capabilities stay locked from ordinary staff."
        size="xl"
      >
        {permTarget && (
          <div className="space-y-4">
            <Field label="Audit Reason (Optional)" htmlFor="ov-reason">
              <Input
                id="ov-reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Reason for granting or revoking individual permission…"
              />
            </Field>
            <div className="max-h-96 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)]">
              {allPermissions.map((p) => {
                const locked = ADMIN_LOCKED_PERMS.has(p.code)
                const roleHas = rolePerms.some((rp) => rp.role_code === permTarget.role_code && rp.permission_code === p.code)
                const ov = overrides.find((o) => o.user_id === permTarget.user_id && o.permission_code === p.code)
                return (
                  <div key={p.code} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                    <div>
                      <p className="font-mono font-bold">
                        {p.code}{' '}
                        {roleHas && <Badge tone="neutral">Role Default</Badge>}
                        {ov && <Badge tone={ov.effect === 'grant' ? 'success' : 'danger'}>Override: {ov.effect}</Badge>}
                      </p>
                      <p className="text-[var(--color-text-muted)]">{p.description}</p>
                    </div>
                    {locked ? (
                      <Badge tone="danger">Admin Locked</Badge>
                    ) : (
                      <div className="flex gap-1">
                        <Button
                          variant={ov?.effect === 'grant' ? 'primary' : 'secondary'}
                          size="sm"
                          disabled={savingOverride === p.code}
                          onClick={() => handleSetOverride(p.code, 'grant')}
                        >
                          Grant
                        </Button>
                        <Button
                          variant={ov?.effect === 'deny' ? 'danger' : 'secondary'}
                          size="sm"
                          disabled={savingOverride === p.code}
                          onClick={() => handleSetOverride(p.code, 'deny')}
                        >
                          Deny
                        </Button>
                        {ov && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={savingOverride === p.code}
                            onClick={() => handleSetOverride(p.code, 'clear')}
                          >
                            Reset
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Assign Staff Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Assign Staff Task"
        subtitle="Assigned staff receive an immediate notification in their Staff Portal."
      >
        <form onSubmit={handleAssignTask} className="space-y-4">
          <Field label="Task Title" htmlFor="at-title" required>
            <Input id="at-title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="e.g. Pack pending electronics orders" required />
          </Field>
          <Field label="Description" htmlFor="at-desc">
            <Textarea id="at-desc" rows={2} value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Assign To" htmlFor="at-user" required>
              <Select id="at-user" value={taskAssignee} onChange={(e) => setTaskAssignee(e.target.value)} required>
                <option value="">Select active staff…</option>
                {staffRows.filter((s) => s.is_active).map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {s.user_profiles?.full_name || s.user_profiles?.email} ({s.staff_roles?.display_name})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Module" htmlFor="at-mod">
              <Select id="at-mod" value={taskModule} onChange={(e) => setTaskModule(e.target.value)}>
                <option value="general">General</option>
                <option value="orders">Orders</option>
                <option value="products">Products</option>
                <option value="inventory">Inventory</option>
                <option value="delivery">Delivery</option>
                <option value="support">Support</option>
                <option value="finance">Finance</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Priority" htmlFor="at-prio">
              <Select id="at-prio" value={taskPriority} onChange={(e) => setTaskPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </Field>
            <Field label="Due Date (Optional)" htmlFor="at-due">
              <Input id="at-due" type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" variant="primary" size="md" loading={savingTask}>
            Create &amp; Notify Staff
          </Button>
        </form>
      </Modal>
    </div>
  )
}
