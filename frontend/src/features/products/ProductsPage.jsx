import { useCallback, useEffect, useState } from 'react'
import { Archive, Image as ImageIcon, Layers, Pencil, Plus, RotateCcw, Sparkles } from 'lucide-react'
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
import { formatINR, logAdminActivity, slugify, uploadAdminImage } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { ProductImagesManager } from './ProductImagesManager'
import { ProductVariantsManager } from './ProductVariantsManager'
import { SAMPLE_CATALOG_PACK } from './sampleCatalogPack'
import { adminReviewProductChange } from '../staff_portal/services/staffService'

const EMPTY_FORM = {
  sku: '',
  name: '',
  slug: '',
  short_description: '',
  description: '',
  brand_id: '',
  category_id: '',
  supplier_id: '',
  tax_category_id: '',
  status: 'draft',
  warranty_info: '',
  mrp: '',
  selling_price: '',
  discount_valid_from: '',
  discount_valid_until: '',
  has_variants: false,
  stock_quantity: '0',
  low_stock_threshold: '5',
  specsText: '',
}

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
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const idx = line.indexOf(':')
      if (idx > 0) {
        const key = line.slice(0, idx).trim()
        const val = line.slice(idx + 1).trim()
        if (key && val) result[key] = val
      }
    })
  return result
}

export function ProductsPage() {
  const { user, isSuperAdmin, hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('products.write')

  const [products, setProducts] = useState([])
  const [brands, setBrands] = useState([])
  const [categories, setCategories] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [taxes, setTaxes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('non_archived')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  // Media & Variants modal
  const [manageProduct, setManageProduct] = useState(null)
  const [manageTab, setManageTab] = useState('images')
  const [manageVariants, setManageVariants] = useState([])
  const [importingPack, setImportingPack] = useState(false)
  const [changeRequests, setChangeRequests] = useState([])

  const loadAll = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [prodRes, brandRes, catRes, supRes, taxRes, crRes] = await Promise.all([
        supabase
          .from('products')
          .select(
            '*, brands(name), categories(name), tax_categories(name), product_images(public_url, is_primary)',
          )
          .order('created_at', { ascending: false }),
        supabase.from('brands').select('id, name').eq('is_active', true).order('name'),
        supabase.from('categories').select('id, name, slug, parent_id').eq('is_active', true).order('name'),
        supabase.from('suppliers').select('id, name, supplier_code').eq('is_active', true).order('name'),
        supabase.from('tax_categories').select('id, name, hsn_sac_code').eq('is_active', true).order('name'),
        isSuperAdmin
          ? supabase
              .from('product_change_requests')
              .select('*, products(name, sku)')
              .eq('status', 'pending')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
      ])
      if (prodRes.error) throw prodRes.error
      setProducts(prodRes.data || [])
      setBrands(brandRes.data || [])
      setCategories(catRes.data || [])
      setSuppliers(supRes.data || [])
      setTaxes(taxRes.data || [])
      setChangeRequests(crRes?.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load products.'))
    } finally {
      setLoading(false)
    }
  }, [isSuperAdmin])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const openCreate = () => {
    setEditing(null)
    setForm({
      ...EMPTY_FORM,
      brand_id: brands[0]?.id || '',
      category_id: categories[0]?.id || '',
    })
    setModalOpen(true)
  }

  const openEdit = (product) => {
    setEditing(product)
    setForm({
      sku: product.sku || '',
      name: product.name || '',
      slug: product.slug || '',
      short_description: product.short_description || '',
      description: product.description || '',
      brand_id: product.brand_id || '',
      category_id: product.category_id || '',
      supplier_id: product.supplier_id || '',
      tax_category_id: product.tax_category_id || '',
      status: product.status || 'draft',
      warranty_info: product.warranty_info || '',
      mrp: String(product.mrp ?? ''),
      selling_price: String(product.selling_price ?? ''),
      discount_valid_from: product.discount_valid_from ? product.discount_valid_from.slice(0, 16) : '',
      discount_valid_until: product.discount_valid_until ? product.discount_valid_until.slice(0, 16) : '',
      has_variants: Boolean(product.has_variants),
      stock_quantity: String(product.stock_quantity ?? 0),
      low_stock_threshold: String(product.low_stock_threshold ?? 5),
      specsText: specsToText(product.specifications),
    })
    setModalOpen(true)
  }

  const openMediaVariants = async (product, tab = 'images') => {
    setManageProduct(product)
    setManageTab(tab)
    const { data } = await supabase
      .from('product_variants')
      .select('id, sku, variant_name')
      .eq('product_id', product.id)
      .order('created_at', { ascending: true })
    setManageVariants(data || [])
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanSku = form.sku.trim().toUpperCase()
    const cleanName = form.name.trim()
    const cleanSlug = slugify(form.slug || cleanName)
    const mrpNum = Number(form.mrp)
    const sellNum = Number(form.selling_price)
    const stockNum = Number(form.stock_quantity)
    const lowNum = Number(form.low_stock_threshold)

    if (!cleanSku || !cleanName || !cleanSlug || !form.brand_id || !form.category_id) {
      toast.error('SKU, product name, slug, brand, and category are required.')
      return
    }
    if (!Number.isFinite(mrpNum) || mrpNum < 0 || !Number.isFinite(sellNum) || sellNum < 0) {
      toast.error('MRP and selling price must be valid non-negative INR amounts.')
      return
    }
    if (sellNum > mrpNum) {
      toast.error('Selling price cannot be higher than MRP.')
      return
    }
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      toast.error('Stock quantity must be a non-negative integer.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        sku: cleanSku,
        name: cleanName,
        slug: cleanSlug,
        short_description: form.short_description.trim() || null,
        description: form.description.trim() || null,
        brand_id: form.brand_id,
        category_id: form.category_id,
        supplier_id: form.supplier_id || null,
        tax_category_id: form.tax_category_id || null,
        status: form.status,
        warranty_info: form.warranty_info.trim() || null,
        mrp: mrpNum,
        selling_price: sellNum,
        discount_valid_from: form.discount_valid_from ? new Date(form.discount_valid_from).toISOString() : null,
        discount_valid_until: form.discount_valid_until ? new Date(form.discount_valid_until).toISOString() : null,
        has_variants: Boolean(form.has_variants),
        low_stock_threshold: Number.isInteger(lowNum) && lowNum >= 0 ? lowNum : 5,
        specifications: textToSpecs(form.specsText),
        updated_by: user?.id || null,
      }

      if (editing) {
        // Keep stock changes audited via Inventory module after creation
        const { error: err } = await supabase.from('products').update(payload).eq('id', editing.id)
        if (err) throw err
        await logAdminActivity('product.updated', 'product', editing.id, { sku: editing.sku, selling_price: editing.selling_price }, payload)
        toast.success(`Product "${cleanName}" updated.`)
      } else {
        payload.stock_quantity = stockNum
        payload.created_by = user?.id || null
        const { data, error: err } = await supabase.from('products').insert(payload).select().single()
        if (err) throw err
        await logAdminActivity('product.created', 'product', data.id, null, { sku: cleanSku, name: cleanName, selling_price: sellNum })
        toast.success(`Product "${cleanName}" created.`)
      }

      setModalOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save product.'))
    } finally {
      setSaving(false)
    }
  }

  const handleImportSamplePack = async () => {
    if (!canWrite || !supabase) return
    setImportingPack(true)
    try {
      const { data: liveProds, error: liveErr } = await supabase
        .from('products')
        .select('id, sku, slug, product_images(id)')
      if (liveErr) throw liveErr

      const brandByName = new Map(brands.map((b) => [b.name.toLowerCase(), b.id]))
      const catBySlug = new Map(categories.map((c) => [c.slug, c.id]))
      const existingBySku = new Map((liveProds || []).map((p) => [p.sku.toUpperCase(), p]))
      const existingBySlug = new Map((liveProds || []).map((p) => [p.slug, p]))

      let createdCount = 0
      let imgUploadedCount = 0

      for (const item of SAMPLE_CATALOG_PACK) {
        const brandId = brandByName.get(item.brandName.toLowerCase()) || brands[0]?.id
        const categoryId = catBySlug.get(item.categorySlug) || categories[0]?.id
        if (!brandId || !categoryId) continue

        const itemSlug = slugify(item.name)
        let targetProd = existingBySku.get(item.sku.toUpperCase()) || existingBySlug.get(itemSlug) || null

        if (!targetProd) {
          const payload = {
            sku: item.sku,
            name: item.name,
            slug: itemSlug,
            short_description: item.short_description,
            brand_id: brandId,
            category_id: categoryId,
            status: 'active',
            warranty_info: item.warranty_info,
            mrp: item.mrp,
            selling_price: item.selling_price,
            stock_quantity: item.stock_quantity,
            low_stock_threshold: item.low_stock_threshold,
            specifications: item.specifications,
            has_variants: false,
            created_by: user?.id || null,
            updated_by: user?.id || null,
          }
          const { data: inserted, error: insErr } = await supabase
            .from('products')
            .insert(payload)
            .select()
            .single()
          if (insErr) throw insErr
          targetProd = inserted
          existingBySku.set(item.sku.toUpperCase(), targetProd)
          existingBySlug.set(itemSlug, targetProd)
          createdCount += 1
        }

        // Upload primary image if the product does not already have one
        const hasImg = Array.isArray(targetProd.product_images) && targetProd.product_images.length > 0
        if (targetProd?.id && !hasImg && item.imageFile) {
          const res = await fetch(`/seed-products/${item.imageFile}`)
          if (res.ok) {
            const blob = await res.blob()
            const file = new File([blob], item.imageFile, { type: blob.type || 'image/jpeg' })
            const { storagePath, publicUrl } = await uploadAdminImage(
              'product-images',
              targetProd.id,
              file,
            )
            const { error: imgErr } = await supabase.from('product_images').insert({
              product_id: targetProd.id,
              storage_path: storagePath,
              public_url: publicUrl,
              alt_text: item.name,
              is_primary: true,
              display_order: 0,
            })
            if (!imgErr) imgUploadedCount += 1
          }
        }
      }

      await logAdminActivity('product.bulk_imported', 'product', null, null, {
        createdCount,
        imgUploadedCount,
      })
      toast.success(
        `Added ${createdCount} new products and uploaded ${imgUploadedCount} images! Total products: ${existingBySku.size}`,
      )
      await loadAll()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Failed to import sample catalogue pack.'))
    } finally {
      setImportingPack(false)
    }
  }

  const toggleArchive = async (product) => {
    const isArchived = Boolean(product.archived_at)
    const msg = isArchived
      ? `Restore "${product.name}" from archive?`
      : `Archive "${product.name}"? Archiving preserves historical order integrity instead of permanently deleting.`
    if (!window.confirm(msg)) return

    const patch = isArchived
      ? { archived_at: null, status: 'inactive', updated_by: user?.id || null }
      : { archived_at: new Date().toISOString(), status: 'archived', updated_by: user?.id || null }

    const { error: err } = await supabase.from('products').update(patch).eq('id', product.id)
    if (err) {
      toast.error(formatSupabaseError(err, 'Failed to update archive status.'))
    } else {
      await logAdminActivity(isArchived ? 'product.restored' : 'product.archived', 'product', product.id)
      toast.success(isArchived ? 'Product restored.' : 'Product archived safely.')
      await loadAll()
    }
  }

  const liveDiscount =
    Number(form.mrp) > 0 && Number(form.selling_price) <= Number(form.mrp)
      ? (((Number(form.mrp) - Number(form.selling_price)) / Number(form.mrp)) * 100).toFixed(1)
      : '0.0'

  const filtered = products.filter((p) => {
    if (statusFilter === 'non_archived' && p.archived_at) return false
    if (statusFilter === 'archived' && !p.archived_at) return false
    if (['draft', 'active', 'inactive'].includes(statusFilter) && (p.status !== statusFilter || p.archived_at)) {
      return false
    }
    if (statusFilter === 'low_stock' && !(p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold && !p.archived_at)) {
      return false
    }
    if (statusFilter === 'out_of_stock' && !(p.stock_quantity === 0 && !p.archived_at)) {
      return false
    }
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.brands?.name || '').toLowerCase().includes(q) ||
      (p.categories?.name || '').toLowerCase().includes(q)
    )
  })

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (row) => {
        const primaryImg =
          row.product_images?.find((i) => i.is_primary)?.public_url ||
          row.product_images?.[0]?.public_url
        return (
          <div className="flex items-center gap-3">
            {primaryImg ? (
              <img
                src={primaryImg}
                alt={row.name}
                className="h-11 w-11 shrink-0 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-studio-bay)] object-contain p-1 mix-blend-multiply"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface-subtle)] text-[10px] font-bold text-[var(--color-text-muted)]">
                NO IMG
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--color-text-primary)]">{row.name}</p>
              <p className="font-mono text-xs text-[var(--color-text-muted)]">
                {row.sku} · {row.brands?.name || '—'} · {row.categories?.name || '—'}
              </p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'price',
      label: 'Pricing (INR)',
      render: (row) => (
        <div className="text-xs">
          <p className="font-bold text-[var(--color-text-primary)]">{formatINR(row.selling_price)}</p>
          <p className="text-[var(--color-text-muted)]">
            MRP {formatINR(row.mrp)} ({Number(row.discount_percent || 0)}% off)
          </p>
        </div>
      ),
    },
    {
      key: 'stock',
      label: 'Stock',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <Badge
            tone={
              row.stock_quantity === 0
                ? 'danger'
                : row.stock_quantity <= row.low_stock_threshold
                  ? 'warning'
                  : 'success'
            }
          >
            {row.stock_quantity} units
          </Badge>
          {row.has_variants && (
            <span className="text-[11px] text-[var(--color-text-muted)]">Variant-managed</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge
          tone={
            row.archived_at
              ? 'danger'
              : row.status === 'active'
                ? 'success'
                : row.status === 'draft'
                  ? 'warning'
                  : 'neutral'
          }
        >
          {row.archived_at ? 'archived' : row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openMediaVariants(row, 'images')}
            title="Manage multiple product images"
            aria-label={`Images for ${row.name}`}
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openMediaVariants(row, 'variants')}
            title="Manage variants (colour, RAM, storage)"
            aria-label={`Variants for ${row.name}`}
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
          </Button>
          {canWrite && (
            <>
              <Button variant="ghost" size="sm" onClick={() => openEdit(row)} aria-label={`Edit ${row.name}`}>
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleArchive(row)}
                title={row.archived_at ? 'Restore product' : 'Archive product'}
                aria-label={row.archived_at ? `Restore ${row.name}` : `Archive ${row.name}`}
              >
                {row.archived_at ? (
                  <RotateCcw className="h-4 w-4 text-[var(--color-success)]" aria-hidden="true" />
                ) : (
                  <Archive className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                )}
              </Button>
            </>
          )}
        </div>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage multi-brand electronics, pricing, MRP, multiple images, and normalized variants. Products are archived rather than permanently deleted to preserve order history."
        actions={
          canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={handleImportSamplePack}
                loading={importingPack}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Import Sample Pack (50+ Store)
              </Button>
              <Button variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Product
              </Button>
            </div>
          )
        }
      />

      {isSuperAdmin && changeRequests.length > 0 && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
          <h2 className="mb-2 text-sm font-extrabold">
            Pending Staff Product Change Requests ({changeRequests.length})
          </h2>
          <div className="space-y-2">
            {changeRequests.map((cr) => (
              <div
                key={cr.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] p-3 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {cr.products?.name || cr.product_id} ({cr.products?.sku})
                  </p>
                  <p className="text-[var(--color-text-secondary)]">Reason: {cr.reason}</p>
                  <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    Proposed: {JSON.stringify(cr.proposed_changes)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      await adminReviewProductChange(cr.id, 'approved', 'Approved by Super Admin')
                      toast.success('Change request approved and applied.')
                      await loadAll()
                    }}
                  >
                    Approve
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      await adminReviewProductChange(cr.id, 'rejected', 'Rejected by Super Admin')
                      toast.info('Change request rejected.')
                      await loadAll()
                    }}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, SKU, brand, category…" />
        <Select
          aria-label="Filter products"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-auto min-w-44"
        >
          <option value="non_archived">All non-archived</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="inactive">Inactive</option>
          <option value="low_stock">Low stock</option>
          <option value="out_of_stock">Out of stock</option>
          <option value="archived">Archived</option>
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        error={error}
        onRetry={loadAll}
        emptyTitle="No products yet"
        emptyDescription="Add a brand first, then create your electronics products with SKU, INR pricing, images, and variants."
        emptyAction={
          canWrite && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              Create First Product
            </Button>
          )
        }
      />

      {/* Product Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Product: ${editing.name}` : 'Create New Product'}
        subtitle="Stock changes after creation are recorded atomically in the Inventory module."
        size="xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="product-form" loading={saving}>
              {editing ? 'Save Product' : 'Create Product'}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="SKU / Product Code" htmlFor="prod-sku" required>
              <Input
                id="prod-sku"
                value={form.sku}
                onChange={(e) => setForm((p) => ({ ...p, sku: e.target.value.toUpperCase() }))}
                placeholder="e.g. BZ-MOB-001"
                required
              />
            </Field>
            <Field label="Product Name" htmlFor="prod-name" required>
              <Input
                id="prod-name"
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value
                  setForm((p) => ({ ...p, name, slug: editing ? p.slug : slugify(name) }))
                }}
                required
              />
            </Field>
            <Field label="URL Slug" htmlFor="prod-slug" required>
              <Input
                id="prod-slug"
                value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: slugify(e.target.value) }))}
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Brand" htmlFor="prod-brand" required>
              <Select
                id="prod-brand"
                value={form.brand_id}
                onChange={(e) => setForm((p) => ({ ...p, brand_id: e.target.value }))}
                required
              >
                <option value="">Select brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category / Subcategory" htmlFor="prod-cat" required>
              <Select
                id="prod-cat"
                value={form.category_id}
                onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}
                required
              >
                <option value="">Select category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parent_id ? `↳ ${c.name}` : c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Supplier (Optional)" htmlFor="prod-sup">
              <Select
                id="prod-sup"
                value={form.supplier_id}
                onChange={(e) => setForm((p) => ({ ...p, supplier_id: e.target.value }))}
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.supplier_code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="GST Tax Category" htmlFor="prod-tax">
              <Select
                id="prod-tax"
                value={form.tax_category_id}
                onChange={(e) => setForm((p) => ({ ...p, tax_category_id: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {taxes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.hsn_sac_code ? `(HSN ${t.hsn_sac_code})` : ''}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="MRP (₹)" htmlFor="prod-mrp" required>
              <Input
                id="prod-mrp"
                type="number"
                step="0.01"
                min="0"
                value={form.mrp}
                onChange={(e) => setForm((p) => ({ ...p, mrp: e.target.value }))}
                required
              />
            </Field>
            <Field
              label="Selling Price (₹)"
              htmlFor="prod-sell"
              required
              hint={`Calculated discount: ${liveDiscount}%`}
            >
              <Input
                id="prod-sell"
                type="number"
                step="0.01"
                min="0"
                value={form.selling_price}
                onChange={(e) => setForm((p) => ({ ...p, selling_price: e.target.value }))}
                required
              />
            </Field>
            <Field label="Status" htmlFor="prod-status">
              <Select
                id="prod-status"
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </Field>
            <Field label="Low-Stock Threshold" htmlFor="prod-low">
              <Input
                id="prod-low"
                type="number"
                min="0"
                value={form.low_stock_threshold}
                onChange={(e) => setForm((p) => ({ ...p, low_stock_threshold: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {!editing && (
              <Field label="Opening Stock" htmlFor="prod-stock">
                <Input
                  id="prod-stock"
                  type="number"
                  min="0"
                  value={form.stock_quantity}
                  onChange={(e) => setForm((p) => ({ ...p, stock_quantity: e.target.value }))}
                />
              </Field>
            )}
            <Field label="Discount Valid From (Optional)" htmlFor="prod-from">
              <Input
                id="prod-from"
                type="datetime-local"
                value={form.discount_valid_from}
                onChange={(e) => setForm((p) => ({ ...p, discount_valid_from: e.target.value }))}
              />
            </Field>
            <Field label="Discount Valid Until (Optional)" htmlFor="prod-until">
              <Input
                id="prod-until"
                type="datetime-local"
                value={form.discount_valid_until}
                onChange={(e) => setForm((p) => ({ ...p, discount_valid_until: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Warranty Information" htmlFor="prod-warranty">
              <Input
                id="prod-warranty"
                value={form.warranty_info}
                onChange={(e) => setForm((p) => ({ ...p, warranty_info: e.target.value }))}
                placeholder="e.g. 1 Year Manufacturer Warranty"
              />
            </Field>
            <Field label="Short Summary" htmlFor="prod-short">
              <Input
                id="prod-short"
                value={form.short_description}
                onChange={(e) => setForm((p) => ({ ...p, short_description: e.target.value }))}
              />
            </Field>
          </div>

          <Field label="Full Description" htmlFor="prod-desc">
            <Textarea
              id="prod-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            />
          </Field>

          <Field
            label="Technical Specifications (one 'Key: Value' per line)"
            htmlFor="prod-specs"
            hint="Example: Processor: Snapdragon 8 Gen 3"
          >
            <Textarea
              id="prod-specs"
              rows={4}
              value={form.specsText}
              onChange={(e) => setForm((p) => ({ ...p, specsText: e.target.value }))}
              placeholder={"Display: 6.7-inch AMOLED 120Hz\nBattery: 5000 mAh"}
            />
          </Field>

          <Checkbox
            id="prod-variants"
            label="This product uses independent colour / RAM / storage variants"
            checked={form.has_variants}
            onChange={(checked) => setForm((p) => ({ ...p, has_variants: checked }))}
          />
        </form>
      </Modal>

      {/* Product Images & Variants Modal */}
      <Modal
        open={Boolean(manageProduct)}
        onClose={() => setManageProduct(null)}
        title={manageProduct ? `${manageProduct.name} (${manageProduct.sku})` : ''}
        subtitle="Manage multi-angle product photography and normalized colour/spec variants."
        size="xl"
      >
        {manageProduct && (
          <div>
            <div className="mb-4 flex gap-2 border-b border-[var(--color-border)] pb-3">
              <Button
                variant={manageTab === 'images' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setManageTab('images')}
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Product Images
              </Button>
              <Button
                variant={manageTab === 'variants' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setManageTab('variants')}
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                Variants &amp; Attributes
              </Button>
            </div>

            {manageTab === 'images' ? (
              <ProductImagesManager
                product={manageProduct}
                variants={manageVariants}
                canWrite={canWrite}
                onChanged={() => void loadAll()}
              />
            ) : (
              <ProductVariantsManager
                product={manageProduct}
                canWrite={canWrite}
                onChanged={() => {
                  void loadAll()
                  void openMediaVariants(manageProduct, 'variants')
                }}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
