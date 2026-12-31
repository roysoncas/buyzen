import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import {
  Checkbox,
  Field,
  Input,
  SearchInput,
  Select,
  Textarea,
} from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { logAdminActivity, removeAdminImage, slugify, uploadAdminImage } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const EMPTY_FORM = {
  parent_id: '',
  name: '',
  name_hi: '',
  slug: '',
  description: '',
  image_url: '',
  image_storage_path: '',
  display_order: 0,
  is_active: true,
}

export function CategoriesPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('categories.write')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')
  const [parentFilter, setParentFilter] = useState('all')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const loadCategories = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true })
        .order('name', { ascending: true })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load categories.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCategories()
  }, [loadCategories])

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows])
  const parentCategories = useMemo(() => rows.filter((r) => !r.parent_id), [rows])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (cat) => {
    setEditing(cat)
    setForm({
      parent_id: cat.parent_id || '',
      name: cat.name || '',
      name_hi: cat.name_hi || '',
      slug: cat.slug || '',
      description: cat.description || '',
      image_url: cat.image_url || '',
      image_storage_path: cat.image_storage_path || '',
      display_order: cat.display_order ?? 0,
      is_active: Boolean(cat.is_active),
    })
    setModalOpen(true)
  }

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const { storagePath, publicUrl } = await uploadAdminImage('category-assets', 'icons', file)
      setForm((prev) => ({
        ...prev,
        image_url: publicUrl,
        image_storage_path: storagePath,
      }))
      toast.success('Category image uploaded.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Image upload failed.'))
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
      toast.error('Category name and slug are required.')
      return
    }
    if (editing && form.parent_id === editing.id) {
      toast.error('A category cannot be its own parent.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        parent_id: form.parent_id || null,
        name: cleanName,
        name_hi: form.name_hi.trim() || null,
        slug: cleanSlug,
        description: form.description.trim() || null,
        image_url: form.image_url.trim() || null,
        image_storage_path: form.image_storage_path || null,
        display_order: Number(form.display_order) || 0,
        is_active: Boolean(form.is_active),
      }

      if (editing) {
        const { error: err } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('category.updated', 'category', editing.id, editing, payload)
        toast.success(`Category "${cleanName}" updated.`)
      } else {
        const { data, error: err } = await supabase
          .from('categories')
          .insert(payload)
          .select()
          .single()
        if (err) throw err
        await logAdminActivity('category.created', 'category', data.id, null, payload)
        toast.success(`Category "${cleanName}" created.`)
      }
      setModalOpen(false)
      await loadCategories()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save category.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (cat) => {
    if (
      !window.confirm(
        `Delete category "${cat.name}"? Categories with subcategories or linked products are protected by database constraints.`,
      )
    ) {
      return
    }
    try {
      const { error: err } = await supabase.from('categories').delete().eq('id', cat.id)
      if (err) throw err
      if (cat.image_storage_path) {
        await removeAdminImage('category-assets', cat.image_storage_path)
      }
      await logAdminActivity('category.deleted', 'category', cat.id, cat, null)
      toast.success(`Category "${cat.name}" deleted.`)
      await loadCategories()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Cannot delete referenced category.'))
    }
  }

  const filtered = rows.filter((c) => {
    if (parentFilter === 'roots' && c.parent_id) return false
    if (parentFilter !== 'all' && parentFilter !== 'roots' && c.parent_id !== parentFilter) {
      return false
    }
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      c.name.toLowerCase().includes(q) ||
      c.slug.toLowerCase().includes(q) ||
      (c.name_hi || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'name',
      label: 'Category',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          {row.image_url && (
            <img
              src={row.image_url}
              alt={row.name}
              className="h-8 w-8 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-studio-bay)] object-contain p-0.5 mix-blend-multiply"
            />
          )}
          <div>
            <p className="font-semibold text-[var(--color-text-primary)]">
              {row.parent_id ? '↳ ' : ''}
              {row.name}
              {row.name_hi ? <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">({row.name_hi})</span> : null}
            </p>
            <p className="font-mono text-xs text-[var(--color-text-muted)]">{row.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'parent',
      label: 'Parent Category',
      render: (row) =>
        row.parent_id ? (
          <Badge tone="brand">{byId.get(row.parent_id)?.name || 'Parent'}</Badge>
        ) : (
          <Badge tone="neutral">Top-level</Badge>
        ),
    },
    { key: 'display_order', label: 'Order' },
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
        title="Categories & Subcategories"
        subtitle="Manage BUYZEN product taxonomy with cycle protection and safe delete constraints."
        actions={
          canWrite && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Category
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search categories…" />
        <Select
          aria-label="Filter by parent category"
          value={parentFilter}
          onChange={(e) => setParentFilter(e.target.value)}
          className="w-auto min-w-48"
        >
          <option value="all">All categories ({rows.length})</option>
          <option value="roots">Top-level only ({parentCategories.length})</option>
          {parentCategories.map((p) => (
            <option key={p.id} value={p.id}>
              Children of {p.name}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadCategories}
        emptyTitle="No categories found"
        emptyDescription="Run database_setup.sql to seed the 7 BUYZEN parent categories and 22 subcategories, or add one here."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Category: ${editing.name}` : 'Create Category'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="category-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category Name (English)" htmlFor="cat-name" required>
              <Input
                id="cat-name"
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value
                  setForm((prev) => ({
                    ...prev,
                    name,
                    slug: editing ? prev.slug : slugify(name),
                  }))
                }}
                required
              />
            </Field>
            <Field label="Name (Hindi — Optional)" htmlFor="cat-name-hi">
              <Input
                id="cat-name-hi"
                value={form.name_hi}
                onChange={(e) => setForm((prev) => ({ ...prev, name_hi: e.target.value }))}
                placeholder="e.g. मोबाइल"
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Unique Slug" htmlFor="cat-slug" required>
              <Input
                id="cat-slug"
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: slugify(e.target.value) }))}
                required
              />
            </Field>

            <Field label="Parent Category" htmlFor="cat-parent">
              <Select
                id="cat-parent"
                value={form.parent_id}
                onChange={(e) => setForm((prev) => ({ ...prev, parent_id: e.target.value }))}
              >
                <option value="">None (Top-level)</option>
                {rows
                  .filter((c) => !editing || c.id !== editing.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parent_id ? `↳ ${c.name}` : c.name}
                    </option>
                  ))}
              </Select>
            </Field>

            <Field label="Display Order" htmlFor="cat-order">
              <Input
                id="cat-order"
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((prev) => ({ ...prev, display_order: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Description" htmlFor="cat-desc">
            <Textarea
              id="cat-desc"
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </Field>

          <Field label="Category Icon / Image (JPEG, PNG, WebP — max 5 MB)" htmlFor="cat-img">
            <div className="flex flex-wrap items-center gap-3">
              {form.image_url && (
                <img
                  src={form.image_url}
                  alt="Category preview"
                  className="h-12 w-12 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-studio-bay)] object-contain p-1 mix-blend-multiply"
                />
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-border)]/50">
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploading ? 'Uploading…' : 'Upload Image'}
                <input
                  id="cat-img"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
            </div>
          </Field>

          <Checkbox
            id="cat-active"
            label="Category is active"
            checked={form.is_active}
            onChange={(checked) => setForm((prev) => ({ ...prev, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
