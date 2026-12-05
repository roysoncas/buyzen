import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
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
import { formatDateTime, formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const STARTER_COUPONS = [
  {
    code: 'WELCOME10',
    description: '10% welcome discount on your first BUYZEN electronics order (up to ₹3,000 off).',
    discount_type: 'percentage',
    discount_value: 10,
    min_cart_amount: 2999,
    max_discount_amount: 3000,
    usage_limit: 500,
    is_active: true,
  },
  {
    code: 'SAVE500',
    description: 'Flat ₹500 instant savings on orders of ₹4,999 and above.',
    discount_type: 'fixed_amount',
    discount_value: 500,
    min_cart_amount: 4999,
    max_discount_amount: null,
    usage_limit: 300,
    is_active: true,
  },
  {
    code: 'TECH1500',
    description: 'Flat ₹1,500 off on laptops, monitors, smartphones & flagship gear (min ₹25,000).',
    discount_type: 'fixed_amount',
    discount_value: 1500,
    min_cart_amount: 25000,
    max_discount_amount: null,
    usage_limit: 200,
    is_active: true,
  },
  {
    code: 'AUDIO15',
    description: '15% off headphones, earbuds, speakers & wearables (up to ₹2,000 off).',
    discount_type: 'percentage',
    discount_value: 15,
    min_cart_amount: 1999,
    max_discount_amount: 2000,
    usage_limit: 250,
    is_active: true,
  },
  {
    code: 'FESTIVE12',
    description: '12% festive savings storewide on orders above ₹9,999 (up to ₹5,000 off).',
    discount_type: 'percentage',
    discount_value: 12,
    min_cart_amount: 9999,
    max_discount_amount: 5000,
    usage_limit: 400,
    is_active: true,
  },
]

function toLocalDateTimeInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const EMPTY_FORM = {
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  min_cart_amount: '0',
  max_discount_amount: '',
  starts_at: '',
  ends_at: '',
  usage_limit: '',
  is_active: true,
}

export function CouponsPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('coupons.write')

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [seeding, setSeeding] = useState(false)

  const loadCoupons = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('coupons')
        .select('*')
        .order('created_at', { ascending: false })
      if (err) throw err
      setRows(data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load coupons.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCoupons()
  }, [loadCoupons])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (coupon) => {
    setEditing(coupon)
    setForm({
      code: coupon.code || '',
      description: coupon.description || '',
      discount_type: coupon.discount_type || 'percentage',
      discount_value: String(coupon.discount_value ?? ''),
      min_cart_amount: String(coupon.min_cart_amount ?? 0),
      max_discount_amount: coupon.max_discount_amount == null ? '' : String(coupon.max_discount_amount),
      starts_at: toLocalDateTimeInput(coupon.starts_at),
      ends_at: toLocalDateTimeInput(coupon.ends_at),
      usage_limit: coupon.usage_limit == null ? '' : String(coupon.usage_limit),
      is_active: Boolean(coupon.is_active),
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const code = form.code.trim().toUpperCase()
    const val = Number(form.discount_value)
    const minCart = Number(form.min_cart_amount || 0)
    const maxDisc = form.max_discount_amount === '' ? null : Number(form.max_discount_amount)
    const limit = form.usage_limit === '' ? null : Number(form.usage_limit)

    if (code.length < 3) {
      toast.error('Coupon code must be at least 3 characters.')
      return
    }
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('Discount value must be greater than 0.')
      return
    }
    if (form.discount_type === 'percentage' && val > 100) {
      toast.error('Percentage discount cannot exceed 100%.')
      return
    }
    if (form.starts_at && form.ends_at && new Date(form.ends_at) < new Date(form.starts_at)) {
      toast.error('End date must be on or after the start date.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        code,
        description: form.description.trim() || null,
        discount_type: form.discount_type,
        discount_value: val,
        min_cart_amount: Number.isFinite(minCart) && minCart >= 0 ? minCart : 0,
        max_discount_amount: maxDisc,
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
        usage_limit: limit,
        is_active: Boolean(form.is_active),
      }

      if (editing) {
        const { error: err } = await supabase.from('coupons').update(payload).eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('coupon.updated', 'coupon', editing.id, editing, payload)
        toast.success(`Coupon "${code}" updated.`)
      } else {
        payload.created_by = user?.id || null
        const { data, error: err } = await supabase.from('coupons').insert(payload).select().single()
        if (err) throw err
        await logAdminActivity('coupon.created', 'coupon', data.id, null, payload)
        toast.success(`Coupon "${code}" created.`)
      }
      setModalOpen(false)
      await loadCoupons()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save coupon.'))
    } finally {
      setSaving(false)
    }
  }

  const handleSeedStarterCoupons = async () => {
    setSeeding(true)
    try {
      const existingCodes = new Set(rows.map((r) => String(r.code || '').toUpperCase()))
      const toInsert = STARTER_COUPONS.filter((c) => !existingCodes.has(c.code)).map((c) => ({
        ...c,
        created_by: user?.id || null,
      }))
      if (toInsert.length === 0) {
        toast.info('All 5 starter coupons are already present.')
        return
      }
      const { data, error: err } = await supabase.from('coupons').insert(toInsert).select()
      if (err) throw err
      for (const created of data || []) {
        await logAdminActivity('coupon.created', 'coupon', created.id, null, {
          code: created.code,
          discount_type: created.discount_type,
          discount_value: created.discount_value,
        })
      }
      toast.success(`Added ${toInsert.length} starter promotional coupons.`)
      await loadCoupons()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not seed starter coupons.'))
    } finally {
      setSeeding(false)
    }
  }

  const handleDelete = async (coupon) => {
    if (!window.confirm(`Delete coupon "${coupon.code}"?`)) return
    try {
      const { error: err } = await supabase.from('coupons').delete().eq('id', coupon.id)
      if (err) throw err
      await logAdminActivity('coupon.deleted', 'coupon', coupon.id, coupon, null)
      toast.success('Coupon deleted.')
      await loadCoupons()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete coupon.'))
    }
  }

  const filtered = rows.filter((c) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return c.code.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
  })

  const columns = [
    {
      key: 'code',
      label: 'Coupon Code',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-[var(--color-brand-primary)]">{r.code}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{r.description || '—'}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      label: 'Discount',
      render: (r) => (
        <div className="text-xs">
          <p className="font-bold">
            {r.discount_type === 'percentage' ? `${r.discount_value}%` : formatINR(r.discount_value)}
          </p>
          <p className="text-[var(--color-text-muted)]">
            Min cart: {formatINR(r.min_cart_amount)}
            {r.max_discount_amount != null ? ` · Max: ${formatINR(r.max_discount_amount)}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'window',
      label: 'Schedule',
      render: (r) => (
        <span className="text-xs text-[var(--color-text-secondary)]">
          {r.starts_at ? formatDateTime(r.starts_at) : 'Immediate'} →{' '}
          {r.ends_at ? formatDateTime(r.ends_at) : 'No expiry'}
        </span>
      ),
    },
    {
      key: 'usage',
      label: 'Usage',
      render: (r) => `${r.usage_count} / ${r.usage_limit ?? '∞'}`,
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
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label={`Edit ${r.code}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(r)} aria-label={`Delete ${r.code}`}>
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
        title="Coupons & Promotions"
        subtitle="Create and manage discount codes ready for future customer checkout redemption."
        actions={
          canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={handleSeedStarterCoupons} loading={seeding}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Seed Starter Coupons
              </Button>
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Coupon
              </Button>
            </div>
          )
        }
      />

      <div className="mb-4 flex items-center justify-between gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search coupon codes…" />
        <p className="text-xs text-[var(--color-text-muted)]">{filtered.length} coupons</p>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadCoupons}
        emptyTitle="No coupons created yet"
        emptyDescription="Create percentage or fixed-INR promotional coupons with cart minimums and validity schedules."
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Coupon: ${editing.code}` : 'Create Coupon'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="coupon-form" loading={saving}>
              Save Coupon
            </Button>
          </>
        }
      >
        <form id="coupon-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Coupon Code" htmlFor="cpn-code" required>
              <Input
                id="cpn-code"
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="e.g. WELCOME10"
                required
              />
            </Field>
            <Field label="Discount Type" htmlFor="cpn-type" required>
              <Select
                id="cpn-type"
                value={form.discount_type}
                onChange={(e) => setForm((p) => ({ ...p, discount_type: e.target.value }))}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed_amount">Fixed Amount (₹)</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label={form.discount_type === 'percentage' ? 'Discount (%)' : 'Discount (₹)'}
              htmlFor="cpn-val"
              required
            >
              <Input
                id="cpn-val"
                type="number"
                step="0.01"
                min="0.01"
                max={form.discount_type === 'percentage' ? '100' : undefined}
                value={form.discount_value}
                onChange={(e) => setForm((p) => ({ ...p, discount_value: e.target.value }))}
                required
              />
            </Field>
            <Field label="Minimum Cart (₹)" htmlFor="cpn-min">
              <Input
                id="cpn-min"
                type="number"
                step="0.01"
                min="0"
                value={form.min_cart_amount}
                onChange={(e) => setForm((p) => ({ ...p, min_cart_amount: e.target.value }))}
              />
            </Field>
            <Field label="Max Discount Cap (₹)" htmlFor="cpn-max" hint="Optional">
              <Input
                id="cpn-max"
                type="number"
                step="0.01"
                min="0"
                value={form.max_discount_amount}
                onChange={(e) => setForm((p) => ({ ...p, max_discount_amount: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start Date" htmlFor="cpn-start">
              <Input
                id="cpn-start"
                type="datetime-local"
                value={form.starts_at}
                onChange={(e) => setForm((p) => ({ ...p, starts_at: e.target.value }))}
              />
            </Field>
            <Field label="End Date" htmlFor="cpn-end">
              <Input
                id="cpn-end"
                type="datetime-local"
                value={form.ends_at}
                onChange={(e) => setForm((p) => ({ ...p, ends_at: e.target.value }))}
              />
            </Field>
            <Field label="Usage Limit" htmlFor="cpn-limit" hint="Blank = unlimited">
              <Input
                id="cpn-limit"
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(e) => setForm((p) => ({ ...p, usage_limit: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Description" htmlFor="cpn-desc">
            <Textarea
              id="cpn-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </Field>

          <Checkbox
            id="cpn-active"
            label="Coupon is active"
            checked={form.is_active}
            onChange={(checked) => setForm((p) => ({ ...p, is_active: checked }))}
          />
        </form>
      </Modal>
    </div>
  )
}
