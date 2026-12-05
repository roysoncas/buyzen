import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, SearchInput, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDate, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const EMPTY_FORM = {
  supplier_code: '',
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  business_address: '',
  gstin: '',
  notes: '',
  is_active: true,
}

export function SuppliersPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('suppliers.write')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const loadSuppliers = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('suppliers')
        .select('*')
        .order('name', { ascending: true })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load suppliers.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSuppliers()
  }, [loadSuppliers])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (sup) => {
    setEditing(sup)
    setForm({
      supplier_code: sup.supplier_code || '',
      name: sup.name || '',
      contact_person: sup.contact_person || '',
      phone: sup.phone || '',
      email: sup.email || '',
      business_address: sup.business_address || '',
      gstin: sup.gstin || '',
      notes: sup.notes || '',
      is_active: Boolean(sup.is_active),
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanCode = form.supplier_code.trim().toUpperCase()
    const cleanName = form.name.trim()
    const cleanGstin = form.gstin.trim().toUpperCase()

    if (!cleanCode || !cleanName) {
      toast.error('Supplier code and name are required.')
      return
    }
    if (cleanGstin && cleanGstin.length !== 15) {
      toast.error('GSTIN must be exactly 15 characters when provided.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        supplier_code: cleanCode,
        name: cleanName,
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        business_address: form.business_address.trim() || null,
        gstin: cleanGstin || null,
        notes: form.notes.trim() || null,
        is_active: Boolean(form.is_active),
      }

      if (editing) {
        const { error: err } = await supabase.from('suppliers').update(payload).eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('supplier.updated', 'supplier', editing.id, editing, payload)
        toast.success(`Supplier "${cleanName}" updated.`)
      } else {
        const { data, error: err } = await supabase
          .from('suppliers')
          .insert(payload)
          .select()
          .single()
        if (err) throw err
        await logAdminActivity('supplier.created', 'supplier', data.id, null, payload)
        toast.success(`Supplier "${cleanName}" created.`)
      }
      setModalOpen(false)
      await loadSuppliers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save supplier.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (sup) => {
    if (!window.confirm(`Delete supplier "${sup.name}"?`)) return
    try {
      const { error: err } = await supabase.from('suppliers').delete().eq('id', sup.id)
      if (err) throw err
      await logAdminActivity('supplier.deleted', 'supplier', sup.id, sup, null)
      toast.success(`Supplier "${sup.name}" deleted.`)
      await loadSuppliers()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete supplier.'))
    }
  }

  const filtered = rows.filter((s) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      s.name.toLowerCase().includes(q) ||
      s.supplier_code.toLowerCase().includes(q) ||
      (s.contact_person || '').toLowerCase().includes(q) ||
      (s.gstin || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'name',
      label: 'Supplier / Dealer',
      render: (row) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">{row.name}</p>
          <p className="font-mono text-xs text-[var(--color-text-muted)]">{row.supplier_code}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      render: (row) => (
        <div className="text-xs">
          <p className="font-medium text-[var(--color-text-primary)]">{row.contact_person || '—'}</p>
          <p className="text-[var(--color-text-muted)]">
            {[row.phone, row.email].filter(Boolean).join(' · ') || 'No contact info'}
          </p>
        </div>
      ),
    },
    {
      key: 'gstin',
      label: 'GSTIN',
      render: (row) => (
        <span className="font-mono text-xs text-[var(--color-text-secondary)]">
          {row.gstin || 'Not supplied'}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (row) => (
        <Badge tone={row.is_active ? 'success' : 'neutral'}>
          {row.is_active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'updated_at',
      label: 'Updated',
      render: (row) => <span className="text-xs text-[var(--color-text-muted)]">{formatDate(row.updated_at)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        canWrite ? (
          <div className="inline-flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => openEdit(row)} aria-label={`Edit ${row.name}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(row)} aria-label={`Delete ${row.name}`}>
              <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">Read-only</span>
        ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Dealers & Suppliers"
        subtitle="Maintain authorized electronics distributors and suppliers (enter GSTIN only when verified and supplied)."
        actions={
          canWrite && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Supplier
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search suppliers, codes, or GSTIN…" />
        <p className="text-xs text-[var(--color-text-muted)]">{filtered.length} suppliers</p>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadSuppliers}
        emptyTitle="No suppliers recorded yet"
        emptyDescription="Add real electronics dealers or distributors as you onboard inventory."
        emptyAction={
          canWrite && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              Add Supplier
            </Button>
          )
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Supplier: ${editing.name}` : 'Add Supplier'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="supplier-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Supplier Code" htmlFor="sup-code" required>
              <Input
                id="sup-code"
                value={form.supplier_code}
                onChange={(e) => setForm((prev) => ({ ...prev, supplier_code: e.target.value.toUpperCase() }))}
                placeholder="e.g. SUP-001"
                required
              />
            </Field>
            <Field label="Supplier Name" htmlFor="sup-name" required>
              <Input
                id="sup-name"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Contact Person" htmlFor="sup-contact">
              <Input
                id="sup-contact"
                value={form.contact_person}
                onChange={(e) => setForm((prev) => ({ ...prev, contact_person: e.target.value }))}
              />
            </Field>
            <Field label="Phone" htmlFor="sup-phone">
              <Input
                id="sup-phone"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
              />
            </Field>
            <Field label="Email" htmlFor="sup-email">
              <Input
                id="sup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
              />
            </Field>
          </div>

          <Field
            label="GSTIN (Optional — 15 characters)"
            htmlFor="sup-gstin"
            hint="Leave empty if not supplied or unregistered."
          >
            <Input
              id="sup-gstin"
              maxLength={15}
              value={form.gstin}
              onChange={(e) => setForm((prev) => ({ ...prev, gstin: e.target.value.toUpperCase() }))}
              placeholder="Optional 15-character GSTIN"
            />
          </Field>

          <Field label="Business Address" htmlFor="sup-address">
            <Textarea
              id="sup-address"
              rows={2}
              value={form.business_address}
              onChange={(e) => setForm((prev) => ({ ...prev, business_address: e.target.value }))}
            />
          </Field>

          <Field label="Notes" htmlFor="sup-notes">
            <Textarea
              id="sup-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
            />
          </Field>

          <Checkbox
            id="sup-active"
            label="Supplier is active"
            checked={form.is_active}
            onChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
