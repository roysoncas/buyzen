import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDate, logAdminActivity } from '../../lib/formatters'
import { SUPPORTED_GST_SLABS } from '../../lib/gstEngine'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const EMPTY_FORM = {
  name: '',
  hsn_sac_code: '',
  cgst_rate: '0',
  sgst_rate: '0',
  igst_rate: '0',
  effective_from: '',
  effective_to: '',
  is_active: true,
  notes: '',
}

export function TaxesPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('taxes.write')

  const [rows, setRows] = useState([])
  const [bizSettings, setBizSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const loadData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [taxRes, bizRes] = await Promise.all([
        supabase.from('tax_categories').select('*').order('name', { ascending: true }),
        supabase
          .from('business_settings')
          .select('is_gst_registered, gstin, tax_pricing_mode, legal_business_name')
          .eq('id', true)
          .maybeSingle(),
      ])
      if (taxRes.error) throw taxRes.error
      setRows(taxRes.data || [])
      setBizSettings(bizRes.data || null)
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load GST configuration.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    setForm({
      name: item.name || '',
      hsn_sac_code: item.hsn_sac_code || '',
      cgst_rate: String(item.cgst_rate ?? 0),
      sgst_rate: String(item.sgst_rate ?? 0),
      igst_rate: String(item.igst_rate ?? 0),
      effective_from: item.effective_from || '',
      effective_to: item.effective_to || '',
      is_active: Boolean(item.is_active),
      notes: item.notes || '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanName = form.name.trim()
    const cgst = Number(form.cgst_rate)
    const sgst = Number(form.sgst_rate)
    const igst = Number(form.igst_rate)

    if (!cleanName) {
      toast.error('Tax category name is required.')
      return
    }
    if ([cgst, sgst, igst].some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      toast.error('CGST, SGST, and IGST rates must be between 0 and 100.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: cleanName,
        hsn_sac_code: form.hsn_sac_code.trim() || null,
        cgst_rate: cgst,
        sgst_rate: sgst,
        igst_rate: igst,
        effective_from: form.effective_from || null,
        effective_to: form.effective_to || null,
        is_active: Boolean(form.is_active),
        notes: form.notes.trim() || null,
      }

      if (editing) {
        const { error: err } = await supabase
          .from('tax_categories')
          .update(payload)
          .eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('tax_category.updated', 'tax_category', editing.id, editing, payload)
        toast.success(`Tax category "${cleanName}" updated.`)
      } else {
        const { data, error: err } = await supabase
          .from('tax_categories')
          .insert(payload)
          .select()
          .single()
        if (err) throw err
        await logAdminActivity('tax_category.created', 'tax_category', data.id, null, payload)
        toast.success(`Tax category "${cleanName}" created.`)
      }
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save tax category.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete tax category "${item.name}"?`)) return
    try {
      const { error: err } = await supabase.from('tax_categories').delete().eq('id', item.id)
      if (err) throw err
      await logAdminActivity('tax_category.deleted', 'tax_category', item.id, item, null)
      toast.success('Tax category removed.')
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete tax category.'))
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Tax Category',
      render: (r) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">{r.name}</p>
          <p className="font-mono text-xs text-[var(--color-text-muted)]">
            HSN/SAC: {r.hsn_sac_code || 'Not set'}
          </p>
        </div>
      ),
    },
    { key: 'cgst_rate', label: 'CGST %', render: (r) => `${r.cgst_rate}%` },
    { key: 'sgst_rate', label: 'SGST %', render: (r) => `${r.sgst_rate}%` },
    { key: 'igst_rate', label: 'IGST %', render: (r) => `${r.igst_rate}%` },
    {
      key: 'effective',
      label: 'Effective Dates',
      render: (r) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {r.effective_from ? formatDate(r.effective_from) : 'Open'} →{' '}
          {r.effective_to ? formatDate(r.effective_to) : 'Open'}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Inactive'}</Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) =>
        canWrite ? (
          <div className="inline-flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.name}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(r)} aria-label={`Delete ${r.name}`}>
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
        title="GST & Tax Configuration"
        subtitle="Configure verified GST categories (CGST, SGST, IGST, HSN/SAC) only after confirming business tax registration details."
        actions={
          canWrite && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Tax Category
            </Button>
          )
        }
      />

      <Card className="mb-5 border-[var(--color-warning)] bg-[var(--color-warning-bg)] p-4">
        <div className="flex items-start gap-2.5 text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
          <div>
            <p className="font-bold text-[var(--color-text-primary)]">
              GST Registration Status:{' '}
              {bizSettings?.is_gst_registered ? 'Registered' : 'Not Registered / Unconfirmed'} ·
              Pricing Mode: {bizSettings?.tax_pricing_mode || 'unconfigured'}
            </p>
            <p className="mt-1 text-[var(--color-text-secondary)]">
              No default GST rates, HSN/SAC codes, or GSTINs are pre-seeded. Production GST tax
              invoices must not be issued until verified registration details are entered under
              Website Settings.
            </p>
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={loadData}
        emptyTitle="No GST tax categories configured"
        emptyDescription="Add verified GST slabs and HSN/SAC mappings when ready to assign tax categories to products."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Tax Category: ${editing.name}` : 'Create GST Tax Category'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="tax-form" loading={saving}>
              Save Tax Category
            </Button>
          </>
        }
      >
        <form id="tax-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category Name" htmlFor="tax-name" required>
              <Input
                id="tax-name"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Verified Electronics Slab"
                required
              />
            </Field>
            <Field label="HSN / SAC Code (Optional)" htmlFor="tax-hsn">
              <Input
                id="tax-hsn"
                value={form.hsn_sac_code}
                onChange={(e) => setForm((p) => ({ ...p, hsn_sac_code: e.target.value }))}
                placeholder="Enter only verified HSN/SAC"
              />
            </Field>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
              Quick Indian GST Slab Preset (auto-splits CGST / SGST / IGST)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_GST_SLABS.map((slab) => (
                <Button
                  key={slab}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      cgst_rate: String(slab / 2),
                      sgst_rate: String(slab / 2),
                      igst_rate: String(slab),
                    }))
                  }
                >
                  {slab}% GST
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="CGST Rate (%)" htmlFor="tax-cgst" required>
              <Input
                id="tax-cgst"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.cgst_rate}
                onChange={(e) => setForm((p) => ({ ...p, cgst_rate: e.target.value }))}
                required
              />
            </Field>
            <Field label="SGST Rate (%)" htmlFor="tax-sgst" required>
              <Input
                id="tax-sgst"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.sgst_rate}
                onChange={(e) => setForm((p) => ({ ...p, sgst_rate: e.target.value }))}
                required
              />
            </Field>
            <Field label="IGST Rate (%)" htmlFor="tax-igst" required>
              <Input
                id="tax-igst"
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.igst_rate}
                onChange={(e) => setForm((p) => ({ ...p, igst_rate: e.target.value }))}
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Effective From" htmlFor="tax-from">
              <Input
                id="tax-from"
                type="date"
                value={form.effective_from}
                onChange={(e) => setForm((p) => ({ ...p, effective_from: e.target.value }))}
              />
            </Field>
            <Field label="Effective To" htmlFor="tax-to">
              <Input
                id="tax-to"
                type="date"
                value={form.effective_to}
                onChange={(e) => setForm((p) => ({ ...p, effective_to: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Notes" htmlFor="tax-notes">
            <Textarea
              id="tax-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </Field>

          <Checkbox
            id="tax-active"
            label="Tax category is active"
            checked={form.is_active}
            onChange={(checked) => setForm((p) => ({ ...p, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
