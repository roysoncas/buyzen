import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import {
  formatDateTime,
  logAdminActivity,
  removeAdminImage,
  uploadAdminImage,
} from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

function toLocalDateTimeInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  image_url: '',
  storage_path: '',
  alt_text: '',
  destination_url: '',
  display_order: 0,
  starts_at: '',
  ends_at: '',
  is_active: true,
}

export function BannersPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('banners.write')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [previewError, setPreviewError] = useState(false)

  const loadBanners = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('homepage_banners')
        .select('*')
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: false })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load homepage banners.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBanners()
  }, [loadBanners])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setPreviewError(false)
    setModalOpen(true)
  }

  const openEdit = (b) => {
    setEditing(b)
    setPreviewError(false)
    setForm({
      title: b.title || '',
      subtitle: b.subtitle || '',
      image_url: b.image_url || '',
      storage_path: b.storage_path || '',
      alt_text: b.alt_text || '',
      destination_url: b.destination_url || '',
      display_order: b.display_order ?? 0,
      starts_at: toLocalDateTimeInput(b.starts_at),
      ends_at: toLocalDateTimeInput(b.ends_at),
      is_active: Boolean(b.is_active),
    })
    setModalOpen(true)
  }

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const { storagePath, publicUrl } = await uploadAdminImage('homepage-banners', 'hero', file)
      setPreviewError(false)
      setForm((p) => ({ ...p, image_url: publicUrl, storage_path: storagePath }))
      toast.success('Banner image uploaded.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Banner upload failed.'))
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('Please enter a banner title.')
      return
    }
    if (!form.image_url.trim()) {
      toast.error('Please upload a banner image or paste an image URL.')
      return
    }
    if (previewError) {
      toast.error('The image URL could not load an image. Use a direct image link (.jpg/.png/.webp) or upload a file.')
      return
    }
    if (form.starts_at && form.ends_at && new Date(form.ends_at) < new Date(form.starts_at)) {
      toast.error('End date must be on or after the start date.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        image_url: form.image_url.trim(),
        storage_path: form.storage_path || null,
        alt_text: form.alt_text.trim() || form.title.trim(),
        destination_url: form.destination_url.trim() || null,
        display_order: Number(form.display_order) || 0,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        is_active: Boolean(form.is_active),
      }

      if (editing) {
        const { error: err } = await supabase
          .from('homepage_banners')
          .update(payload)
          .eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('banner.updated', 'homepage_banner', editing.id, editing, payload)
        toast.success('Banner updated.')
      } else {
        payload.created_by = user?.id || null
        const { data, error: err } = await supabase
          .from('homepage_banners')
          .insert(payload)
          .select()
          .single()
        if (err) throw err
        await logAdminActivity('banner.created', 'homepage_banner', data.id, null, payload)
        toast.success('Banner created.')
      }
      setModalOpen(false)
      await loadBanners()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save banner.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (b) => {
    if (!window.confirm(`Delete banner "${b.title}"?`)) return
    try {
      const { error: err } = await supabase.from('homepage_banners').delete().eq('id', b.id)
      if (err) throw err
      if (b.storage_path) await removeAdminImage('homepage-banners', b.storage_path)
      await logAdminActivity('banner.deleted', 'homepage_banner', b.id, b, null)
      toast.success('Banner deleted.')
      await loadBanners()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete banner.'))
    }
  }

  const columns = [
    {
      key: 'title',
      label: 'Banner',
      render: (r) => (
        <div className="flex items-center gap-3">
          <img
            src={r.image_url}
            alt={r.alt_text || r.title}
            className="h-12 w-20 shrink-0 rounded-lg border border-[var(--color-border)] object-cover"
          />
          <div>
            <p className="font-semibold text-[var(--color-text-primary)]">{r.title}</p>
            <p className="text-xs text-[var(--color-text-muted)]">{r.subtitle || r.destination_url || '—'}</p>
          </div>
        </div>
      ),
    },
    { key: 'display_order', label: 'Order' },
    {
      key: 'schedule',
      label: 'Schedule',
      render: (r) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {r.starts_at ? formatDateTime(r.starts_at) : 'Immediate'} →{' '}
          {r.ends_at ? formatDateTime(r.ends_at) : 'Always'}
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
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.title}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(r)} aria-label={`Delete ${r.title}`}>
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
        title="Banners & Homepage Content"
        subtitle="Manage scheduled promotional banners and hero campaigns ready for the future BUYZEN storefront."
        actions={
          canWrite && (
            <Button variant="primary" onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Banner
            </Button>
          )
        }
      />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={loadBanners}
        emptyTitle="No banners created yet"
        emptyDescription="Upload original BUYZEN promotional campaign banners (JPEG, PNG, or WebP, max 5 MB)."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Banner: ${editing.title}` : 'Create Banner'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="banner-form" loading={saving}>
              Save Banner
            </Button>
          </>
        }
      >
        <form id="banner-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Banner Title" htmlFor="bn-title" required>
              <Input
                id="bn-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </Field>
            <Field label="Subtitle (Optional)" htmlFor="bn-sub">
              <Input
                id="bn-sub"
                value={form.subtitle}
                onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Banner Artwork (Upload JPEG/PNG/WebP max 5 MB, or paste Image URL)" htmlFor="bn-file" required>
            <div className="space-y-2.5">
              {form.image_url && !previewError && (
                <img
                  src={form.image_url}
                  alt={form.alt_text || 'Banner preview'}
                  onError={() => setPreviewError(true)}
                  className="max-h-36 w-full rounded-lg border border-[var(--color-border)] object-cover"
                />
              )}
              {form.image_url && previewError && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Could not load image preview. That link looks like a webpage rather than a direct image file (<code>.jpg</code>, <code>.png</code>, <code>.webp</code>). Right-click the image and choose <strong>Copy image address</strong>, or click <strong>Upload Banner Image</strong>.
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-border)]/50">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {uploading ? 'Uploading…' : 'Upload Banner Image'}
                  <input
                    id="bn-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
                <Input
                  id="bn-image-url"
                  type="url"
                  value={form.image_url}
                  onChange={(e) => {
                    setPreviewError(false)
                    setForm((p) => ({ ...p, image_url: e.target.value, storage_path: '' }))
                  }}
                  placeholder="Or paste direct image URL (https://.../banner.jpg)"
                />
              </div>
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Alt Text" htmlFor="bn-alt" required>
              <Input
                id="bn-alt"
                value={form.alt_text}
                onChange={(e) => setForm((p) => ({ ...p, alt_text: e.target.value }))}
                placeholder="Accessible description of banner"
                required
              />
            </Field>
            <Field label="Destination URL" htmlFor="bn-url">
              <Input
                id="bn-url"
                value={form.destination_url}
                onChange={(e) => setForm((p) => ({ ...p, destination_url: e.target.value }))}
                placeholder="/categories/gaming"
              />
            </Field>
            <Field label="Display Order" htmlFor="bn-order">
              <Input
                id="bn-order"
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((p) => ({ ...p, display_order: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start Date (Optional)" htmlFor="bn-start">
              <Input
                id="bn-start"
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
              />
            </Field>
            <Field label="End Date (Optional)" htmlFor="bn-end">
              <Input
                id="bn-end"
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
              />
            </Field>
          </div>

          <Checkbox
            id="bn-active"
            label="Banner is active"
            checked={form.is_active}
            onChange={(checked) => setForm((p) => ({ ...p, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
