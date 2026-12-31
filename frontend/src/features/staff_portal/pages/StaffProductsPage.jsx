import { useCallback, useEffect, useState } from 'react'
import { FileEdit, Image as ImageIcon, Pencil } from 'lucide-react'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { DataTable } from '../../../components/ui/DataTable'
import { PageHeader } from '../../../components/ui/FeedbackStates'
import { Field, Input, SearchInput, Select, Textarea } from '../../../components/ui/FormFields'
import { Modal } from '../../../components/ui/Modal'
import { useToast } from '../../../hooks/useToast'
import { formatDateTime, formatINR, logAdminActivity } from '../../../lib/formatters'
import { formatSupabaseError, supabase } from '../../../lib/supabaseClient'
import { useAuth } from '../../auth/AuthContext'
import { ProductImagesManager } from '../../products/ProductImagesManager'
import { submitStaffProductChange } from '../services/staffService'

function specsToText(obj) {
  if (!obj || typeof obj !== 'object') return ''
  return Object.entries(obj)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')
}

function textToSpecs(text) {
  const result = {}
  String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .forEach((line) => {
      const idx = line.indexOf(':')
      if (idx > 0) {
        const k = line.slice(0, idx).trim()
        const v = line.slice(idx + 1).trim()
        if (k && v) result[k] = v
      }
    })
  return result
}

export function StaffProductsPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canEditDetails = hasPermission('products.write')
  const canDirectPrice = hasPermission('products.pricing')
  const canSubmitReview = hasPermission('products.submit_review') || canEditDetails

  const [products, setProducts] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  // Edit permitted product details
  const [editing, setEditing] = useState(null)
  const [shortDesc, setShortDesc] = useState('')
  const [desc, setDesc] = useState('')
  const [warranty, setWarranty] = useState('')
  const [specsText, setSpecsText] = useState('')
  const [savingDetails, setSavingDetails] = useState(false)

  // Price / Status review modal
  const [reviewTarget, setReviewTarget] = useState(null)
  const [reqMrp, setReqMrp] = useState('')
  const [reqSelling, setReqSelling] = useState('')
  const [reqStatus, setReqStatus] = useState('active')
  const [reqReason, setReqReason] = useState('')
  const [submittingReq, setSubmittingReq] = useState(false)

  // Images modal
  const [imagesProduct, setImagesProduct] = useState(null)

  const loadData = useCallback(async () => {
    if (!supabase || !user?.id) return
    setLoading(true)
    setError(null)
    try {
      const [prodRes, reqRes] = await Promise.all([
        supabase
          .from('products')
          .select('*, brands(name), categories(name), product_images(public_url, is_primary)')
          .is('archived_at', null)
          .order('created_at', { ascending: false }),
        supabase
          .from('product_change_requests')
          .select('*, products(name, sku)')
          .order('created_at', { ascending: false })
          .limit(20),
      ])
      if (prodRes.error) throw prodRes.error
      setProducts(prodRes.data || [])
      setRequests(reqRes.error ? [] : reqRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load products.'))
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const openEditDetails = (prod) => {
    setEditing(prod)
    setShortDesc(prod.short_description || '')
    setDesc(prod.description || '')
    setWarranty(prod.warranty_info || '')
    setSpecsText(specsToText(prod.specifications))
  }

  const handleSaveDetails = async (e) => {
    e.preventDefault()
    if (!editing) return
    setSavingDetails(true)
    try {
      const patch = {
        short_description: shortDesc.trim() || null,
        description: desc.trim() || null,
        warranty_info: warranty.trim() || null,
        specifications: textToSpecs(specsText),
        updated_by: user?.id || null,
      }
      const { error: err } = await supabase.from('products').update(patch).eq('id', editing.id)
      if (err) throw err
      await logAdminActivity('product.details_updated_staff', 'product', editing.id, null, patch)
      toast.success(`Updated details for "${editing.name}".`)
      setEditing(null)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save product details.'))
    } finally {
      setSavingDetails(false)
    }
  }

  const openReviewModal = (prod) => {
    setReviewTarget(prod)
    setReqMrp(String(prod.mrp ?? ''))
    setReqSelling(String(prod.selling_price ?? ''))
    setReqStatus(prod.status || 'active')
    setReqReason('')
  }

  const handleSubmitReview = async (e) => {
    e.preventDefault()
    if (!reviewTarget) return
    if (reqReason.trim().length < 3) {
      toast.error('Enter a clear reason for Super Admin approval.')
      return
    }
    setSubmittingReq(true)
    try {
      await submitStaffProductChange(
        reviewTarget.id,
        {
          mrp: Number(reqMrp),
          selling_price: Number(reqSelling),
          status: reqStatus,
        },
        reqReason.trim(),
      )
      toast.success('Price/status change submitted for Super Admin review.')
      setReviewTarget(null)
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not submit change request.'))
    } finally {
      setSubmittingReq(false)
    }
  }

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.brands?.name || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (r) => {
        const img = r.product_images?.find((i) => i.is_primary)?.public_url || r.product_images?.[0]?.public_url
        return (
          <div className="flex items-center gap-3">
            {img ? (
              <img src={img} alt="" className="h-10 w-10 rounded-[var(--radius-sm)] bg-[var(--color-studio-bay)] object-contain p-1 mix-blend-multiply" />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-surface-subtle)] text-[10px]">
                NO IMG
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-bold">{r.name}</p>
              <p className="font-mono text-xs text-[var(--color-text-muted)]">
                {r.sku} · {r.brands?.name} · {r.categories?.name}
              </p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'price',
      label: 'Pricing (INR)',
      render: (r) => (
        <div className="text-xs">
          <p className="tabular-nums font-bold">{formatINR(r.selling_price)}</p>
          <p className="tabular-nums text-[var(--color-text-muted)]">MRP {formatINR(r.mrp)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={r.status === 'active' ? 'success' : 'neutral'}>{r.status}</Badge>,
    },
    {
      key: 'actions',
      label: 'Staff Actions',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canEditDetails && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setImagesProduct(r)} title="Manage images">
                <ImageIcon className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => openEditDetails(r)} title="Edit specs & copy">
                <Pencil className="h-4 w-4" />
              </Button>
            </>
          )}
          {canSubmitReview && !canDirectPrice && (
            <Button variant="secondary" size="sm" onClick={() => openReviewModal(r)}>
              <FileEdit className="h-3.5 w-3.5" />
              Request Price/Status Change
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Product Operations"
        subtitle="Edit permitted product descriptions, specifications, and imagery. Direct MRP/selling price changes & archiving require Super Admin approval."
      />

      <SearchInput value={search} onChange={setSearch} placeholder="Search SKU, product name, brand…" />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadData}
        emptyTitle="No products found"
      />

      {requests.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold">My Product Change Requests ({requests.length})</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {requests.map((cr) => (
              <div
                key={cr.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] p-4 text-xs"
              >
                <div>
                  <p className="font-bold">{cr.products?.name || cr.product_id}</p>
                  <p className="mt-0.5 text-[var(--color-text-secondary)]">Reason: {cr.reason}</p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--color-text-muted)]">
                    Proposed: {JSON.stringify(cr.proposed_changes)}
                  </p>
                  {cr.review_notes && <p className="mt-1 text-[var(--color-brand-primary)]">Admin note: {cr.review_notes}</p>}
                </div>
                <div className="text-right">
                  <Badge tone={cr.status === 'approved' ? 'success' : cr.status === 'rejected' ? 'danger' : 'warning'}>
                    {cr.status}
                  </Badge>
                  <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">{formatDateTime(cr.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Permitted Details Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit Permitted Details: ${editing.name}` : ''}
        subtitle="Descriptions, warranty, and technical specs update directly; pricing/MRP is protected."
        size="lg"
      >
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <Field label="Short Description" htmlFor="sp-short">
            <Input id="sp-short" value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} />
          </Field>
          <Field label="Full Description" htmlFor="sp-desc">
            <Textarea id="sp-desc" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} />
          </Field>
          <Field label="Warranty Info" htmlFor="sp-war">
            <Input id="sp-war" value={warranty} onChange={(e) => setWarranty(e.target.value)} />
          </Field>
          <Field label="Specifications (Key: Value per line)" htmlFor="sp-specs">
            <Textarea id="sp-specs" rows={4} value={specsText} onChange={(e) => setSpecsText(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" size="md" loading={savingDetails}>
            Save Details
          </Button>
        </form>
      </Modal>

      {/* Price / Status Change Request Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={reviewTarget ? `Request Approval: ${reviewTarget.name}` : ''}
        subtitle="Super Admin reviews and approves proposed MRP, selling price, or status changes."
      >
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Proposed MRP (₹)" htmlFor="rq-mrp" required>
              <Input id="rq-mrp" type="number" step="0.01" value={reqMrp} onChange={(e) => setReqMrp(e.target.value)} required />
            </Field>
            <Field label="Proposed Selling (₹)" htmlFor="rq-sell" required>
              <Input id="rq-sell" type="number" step="0.01" value={reqSelling} onChange={(e) => setReqSelling(e.target.value)} required />
            </Field>
            <Field label="Proposed Status" htmlFor="rq-stat">
              <Select id="rq-stat" value={reqStatus} onChange={(e) => setReqStatus(e.target.value)}>
                <option value="active">active</option>
                <option value="draft">draft</option>
                <option value="inactive">inactive</option>
              </Select>
            </Field>
          </div>
          <Field label="Justification Reason" htmlFor="rq-reason" required>
            <Textarea
              id="rq-reason"
              rows={2}
              value={reqReason}
              onChange={(e) => setReqReason(e.target.value)}
              placeholder="Explain why pricing or status should change…"
              required
            />
          </Field>
          <Button type="submit" variant="primary" size="md" loading={submittingReq}>
            Submit for Super Admin Review
          </Button>
        </form>
      </Modal>

      {/* Images Modal */}
      <Modal
        open={Boolean(imagesProduct)}
        onClose={() => setImagesProduct(null)}
        title={imagesProduct ? `Manage Images: ${imagesProduct.name}` : ''}
        size="xl"
      >
        {imagesProduct && (
          <ProductImagesManager
            product={imagesProduct}
            canWrite={canEditDetails}
            onChanged={() => void loadData()}
          />
        )}
      </Modal>
    </div>
  )
}
