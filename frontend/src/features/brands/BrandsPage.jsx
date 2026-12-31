import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, SearchInput, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import {
  formatDate,
  logAdminActivity,
  removeAdminImage,
  slugify,
  uploadAdminImage,
} from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const EMPTY_FORM = {
  name: '',
  slug: '',
  description: '',
  logo_url: '',
  logo_storage_path: '',
  is_active: true,
}

export function BrandsPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('brands.write')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const loadBrands = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('brands')
        .select('*')
        .order('name', { ascending: true })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load brands.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBrands()
  }, [loadBrands])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (brand) => {
    setEditing(brand)
    setForm({
      name: brand.name || '',
      slug: brand.slug || '',
      description: brand.description || '',
      logo_url: brand.logo_url || '',
      logo_storage_path: brand.logo_storage_path || '',
      is_active: Boolean(brand.is_active),
    })
    setModalOpen(true)
  }

  const handleLogoUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const { storagePath, publicUrl } = await uploadAdminImage('brand-assets', 'logos', file)
      setForm((prev) => ({
        ...prev,
        logo_url: publicUrl,
        logo_storage_path: storagePath,
      }))
      toast.success('Brand logo uploaded to Supabase Storage.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Logo upload failed.'))
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanName = form.name.trim()
    const cleanSlug = slugify(form.slug || cleanName)
    if (!cleanName || !cleanSlug) {
      toast.error('Brand name and a valid slug are required.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: cleanName,
        slug: cleanSlug,
        description: form.description.trim() || null,
        logo_url: form.logo_url.trim() || null,
        logo_storage_path: form.logo_storage_path || null,
        is_active: Boolean(form.is_active),
      }

      if (editing) {
        const { error: err } = await supabase.from('brands').update(payload).eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('brand.updated', 'brand', editing.id, editing, payload)
        toast.success(`Brand "${cleanName}" updated.`)
      } else {
        const { data, error: err } = await supabase.from('brands').insert(payload).select().single()
        if (err) throw err
        await logAdminActivity('brand.created', 'brand', data.id, null, payload)
        toast.success(`Brand "${cleanName}" created.`)
      }
      setModalOpen(false)
      await loadBrands()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save brand.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (brand) => {
    if (!window.confirm(`Delete brand "${brand.name}"? Brands linked to products cannot be deleted.`)) {
      return
    }
    try {
      const { error: err } = await supabase.from('brands').delete().eq('id', brand.id)
      if (err) throw err
      if (brand.logo_storage_path) {
        await removeAdminImage('brand-assets', brand.logo_storage_path)
      }
      await logAdminActivity('brand.deleted', 'brand', brand.id, brand, null)
      toast.success(`Brand "${brand.name}" deleted.`)
      await loadBrands()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete brand.'))
    }
  }

  const filtered = rows.filter((b) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return b.name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)
  })

  const columns = [
    {
      key: 'name',
      label: 'Brand',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.logo_url ? (
            <img
              src={row.logo_url}
              alt={row.name}
              className="h-9 w-9 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-studio-bay)] object-contain p-1 mix-blend-multiply"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-surface-subtle)] text-xs font-bold text-[var(--color-text-secondary)]">
              {row.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="font-semibold text-[var(--color-text-primary)]">{row.name}</p>
            <p className="font-mono text-xs text-[var(--color-text-muted)]">{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'description',
      label: 'Description',
      render: (row) => (
        <span className="line-clamp-2 max-w-xs text-xs text-[var(--color-text-secondary)]">
          {row.description || '—'}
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
      key: 'created_at',
      label: 'Created',
      render: (row) => <span className="text-xs text-[var(--color-text-muted)]">{formatDate(row.created_at)}</span>,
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
        title="Brands"
        subtitle="Manage multi-brand electronics manufacturers for BUYZEN."
        actions={
          canWrite && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Brand
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search brands by name or slug…" />
        <p className="text-xs text-[var(--color-text-muted)]">{filtered.length} brands</p>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadBrands}
        emptyTitle="No brands yet"
        emptyDescription="Add electronics manufacturers such as Samsung, Apple, ASUS, Logitech, Sony, or TP-Link."
        emptyAction={
          canWrite && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              Add First Brand
            </Button>
          )
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Brand: ${editing.name}` : 'Create Brand'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="brand-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Brand'}
            </Button>
          </>
        }
      >
        <form id="brand-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Brand Name" htmlFor="brand-name" required>
              <Input
                id="brand-name"
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value
                  setForm((prev) => ({
                    ...prev,
                    name,
                    slug: editing ? prev.slug : slugify(name),
                  }))
                }}
                placeholder="e.g. Sony"
                required
              />
            </Field>

            <Field label="Unique Slug" htmlFor="brand-slug" required hint="Lowercase letters, numbers, hyphens">
              <Input
                id="brand-slug"
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
                placeholder="e.g. sony"
                required
              />
            </Field>
          </div>

          <Field label="Description" htmlFor="brand-desc">
            <Textarea
              id="brand-desc"
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Short description of the electronics manufacturer"
            />
          </Field>

          <Field label="Brand Logo (JPEG, PNG, WebP — max 5 MB)" htmlFor="brand-logo-file">
            <div className="flex flex-wrap items-center gap-3">
              {form.logo_url && (
                <img
                  src={form.logo_url}
                  alt="Brand logo preview"
                  className="h-12 w-12 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-studio-bay)] object-contain p-1 mix-blend-multiply"
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-border)]/50">
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploading ? 'Uploading…' : 'Upload Logo'}
                <input
                  id="brand-logo-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleLogoUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
          </Field>

          <Checkbox
            id="brand-active"
            label="Brand is active"
            checked={form.is_active}
            onChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
