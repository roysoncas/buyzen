import { useCallback, useEffect, useState } from 'react'
import { ArrowUpDown, PlusCircle } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { PageHeader } from '../../components/ui/FeedbackStates'
import { Field, Input, SearchInput, Select, Textarea } from '../../components/ui/FormFields'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../hooks/useToast'
import { formatDateTime } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function InventoryPage() {
  const { hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('inventory.write')

  const [tab, setTab] = useState('levels')
  const [products, setProducts] = useState([])
  const [variants, setVariants] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  // Stock Adjustment Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [targetProductId, setTargetProductId] = useState('')
  const [targetVariantId, setTargetVariantId] = useState('')
  const [movementType, setMovementType] = useState('stock_in')
  const [quantityInput, setQuantityInput] = useState('')
  const [reason, setReason] = useState('')
  const [referenceCode, setReferenceCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadInventory = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [prodRes, varRes, movRes] = await Promise.all([
        supabase
          .from('products')
          .select('id, sku, name, stock_quantity, low_stock_threshold, has_variants, status, archived_at')
          .is('archived_at', null)
          .order('stock_quantity', { ascending: true }),
        supabase
          .from('product_variants')
          .select('id, product_id, sku, variant_name, stock_quantity, low_stock_threshold, products(name)')
          .is('archived_at', null)
          .order('stock_quantity', { ascending: true }),
        supabase
          .from('stock_movements')
          .select('*, products(name, sku), product_variants(variant_name, sku)')
          .order('created_at', { ascending: false })
          .limit(100),
      ])
      if (prodRes.error) throw prodRes.error
      if (varRes.error) throw varRes.error
      if (movRes.error) throw movRes.error
      setProducts(prodRes.data || [])
      setVariants(varRes.data || [])
      setMovements(movRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load inventory.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadInventory()
  }, [loadInventory])

  const openAdjustModal = (productId = '', variantId = '') => {
    setTargetProductId(productId || products[0]?.id || '')
    setTargetVariantId(variantId)
    setMovementType('stock_in')
    setQuantityInput('')
    setReason('')
    setReferenceCode('')
    setModalOpen(true)
  }

  const handleAdjust = async (e) => {
    e.preventDefault()
    const rawQty = Number(quantityInput)
    if (!targetProductId || !Number.isInteger(rawQty) || rawQty === 0) {
      toast.error('Select a product and enter a non-zero whole number quantity.')
      return
    }
    if (reason.trim().length < 3) {
      toast.error('Please enter a reason (at least 3 characters) for audit history.')
      return
    }

    // Automatically apply negative sign for stock_out / damaged if user entered positive number
    let delta = rawQty
    if ((movementType === 'stock_out' || movementType === 'damaged') && delta > 0) {
      delta = -delta
    } else if ((movementType === 'stock_in' || movementType === 'return_restocked') && delta < 0) {
      delta = Math.abs(delta)
    }

    setSubmitting(true)
    try {
      const { error: rpcErr } = await supabase.rpc('admin_adjust_stock', {
        p_product_id: targetProductId,
        p_variant_id: targetVariantId || null,
        p_movement_type: movementType,
        p_quantity_delta: delta,
        p_reason: reason.trim(),
        p_reference_code: referenceCode.trim() || null,
      })
      if (rpcErr) throw rpcErr
      toast.success('Stock adjusted atomically and logged in movement history.')
      setModalOpen(false)
      await loadInventory()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Stock adjustment rejected.'))
    } finally {
      setSubmitting(false)
    }
  }

  // Build flat inventory rows: standalone products + individual variants
  const stockRows = [
    ...products
      .filter((p) => !p.has_variants)
      .map((p) => ({
        id: `p-${p.id}`,
        productId: p.id,
        variantId: '',
        sku: p.sku,
        label: p.name,
        kind: 'Product',
        stock: p.stock_quantity,
        threshold: p.low_stock_threshold,
      })),
    ...variants.map((v) => ({
      id: `v-${v.id}`,
      productId: v.product_id,
      variantId: v.id,
      sku: v.sku,
      label: `${v.products?.name || 'Product'} — ${v.variant_name}`,
      kind: 'Variant',
      stock: v.stock_quantity,
      threshold: v.low_stock_threshold,
    })),
  ].filter((row) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return row.label.toLowerCase().includes(q) || row.sku.toLowerCase().includes(q)
  })

  const filteredMovements = movements.filter((m) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      (m.products?.name || '').toLowerCase().includes(q) ||
      (m.products?.sku || '').toLowerCase().includes(q) ||
      (m.reason || '').toLowerCase().includes(q) ||
      (m.reference_code || '').toLowerCase().includes(q)
    )
  })

  const levelColumns = [
    {
      key: 'label',
      label: 'Item',
      render: (row) => (
        <div>
          <p className="font-semibold text-[var(--color-text-primary)]">{row.label}</p>
          <p className="font-mono text-xs text-[var(--color-text-muted)]">
            {row.sku} · {row.kind}
          </p>
        </div>
      ),
    },
    {
      key: 'stock',
      label: 'Current Stock',
      render: (row) => (
        <span className="text-base font-extrabold text-[var(--color-text-primary)]">{row.stock}</span>
      ),
    },
    { key: 'threshold', label: 'Low-Stock Threshold' },
    {
      key: 'status',
      label: 'Availability',
      render: (row) =>
        row.stock === 0 ? (
          <Badge tone="danger">Out of Stock</Badge>
        ) : row.stock <= row.threshold ? (
          <Badge tone="warning">Low Stock</Badge>
        ) : (
          <Badge tone="success">In Stock</Badge>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        canWrite ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => openAdjustModal(row.productId, row.variantId)}
          >
            <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
            Adjust Stock
          </Button>
        ) : (
          <span className="text-xs text-[var(--color-text-muted)]">Read-only</span>
        ),
    },
  ]

  const movementColumns = [
    {
      key: 'created_at',
      label: 'Timestamp (IST)',
      render: (m) => <span className="text-xs text-[var(--color-text-muted)]">{formatDateTime(m.created_at)}</span>,
    },
    {
      key: 'item',
      label: 'Product / Variant',
      render: (m) => (
        <div className="text-xs">
          <p className="font-semibold text-[var(--color-text-primary)]">{m.products?.name || '—'}</p>
          <p className="font-mono text-[var(--color-text-muted)]">
            {m.product_variants ? `${m.product_variants.variant_name} (${m.product_variants.sku})` : m.products?.sku}
          </p>
        </div>
      ),
    },
    {
      key: 'movement_type',
      label: 'Type',
      render: (m) => <Badge tone="neutral">{m.movement_type.replace(/_/g, ' ')}</Badge>,
    },
    {
      key: 'delta',
      label: 'Change',
      render: (m) => (
        <div className="text-xs">
          <Badge tone={m.quantity_delta > 0 ? 'success' : 'danger'}>
            {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
          </Badge>
          <span className="ml-2 text-[var(--color-text-muted)]">
            {m.stock_before} → <strong>{m.stock_after}</strong>
          </span>
        </div>
      ),
    },
    {
      key: 'reason',
      label: 'Reason & Reference',
      render: (m) => (
        <div className="text-xs">
          <p className="text-[var(--color-text-primary)]">{m.reason}</p>
          {m.reference_code && (
            <p className="font-mono text-[var(--color-text-muted)]">Ref: {m.reference_code}</p>
          )}
        </div>
      ),
    },
  ]

  const productVariantsForModal = variants.filter((v) => v.product_id === targetProductId)

  return (
    <div>
      <PageHeader
        title="Inventory & Stock Management"
        subtitle="Atomic stock adjustments with negative-stock protection, low-stock alerts, and full audit history."
        actions={
          canWrite && (
            <Button variant="primary" onClick={() => openAdjustModal()}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Record Stock Adjustment
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            variant={tab === 'levels' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('levels')}
          >
            Stock Levels ({stockRows.length})
          </Button>
          <Button
            variant={tab === 'history' ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab('history')}
          >
            Movement History ({movements.length})
          </Button>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="Search SKU, product, reason…" />
      </div>

      {tab === 'levels' ? (
        <DataTable
          columns={levelColumns}
          rows={stockRows}
          loading={loading}
          error={error}
          onRetry={loadInventory}
          emptyTitle="No inventory items yet"
          emptyDescription="Add products (or variants) first to track and adjust stock quantities."
        />
      ) : (
        <DataTable
          columns={movementColumns}
          rows={filteredMovements}
          loading={loading}
          error={error}
          onRetry={loadInventory}
          emptyTitle="No stock movements recorded"
          emptyDescription="Every stock addition, reduction, correction, or damaged-stock entry is permanently audited here."
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Atomic Stock Adjustment"
        subtitle="Executed inside PostgreSQL with row-level locking. Negative stock balances are blocked."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="stock-form" loading={submitting}>
              Apply Adjustment
            </Button>
          </>
        }
      >
        <form id="stock-form" onSubmit={handleAdjust} className="space-y-4">
          <Field label="Product" htmlFor="inv-prod" required>
            <Select
              id="inv-prod"
              value={targetProductId}
              onChange={(e) => {
                setTargetProductId(e.target.value)
                setTargetVariantId('')
              }}
              required
            >
              <option value="">Select product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Current: {p.stock_quantity}
                </option>
              ))}
            </Select>
          </Field>

          {productVariantsForModal.length > 0 && (
            <Field label="Variant" htmlFor="inv-var" required>
              <Select
                id="inv-var"
                value={targetVariantId}
                onChange={(e) => setTargetVariantId(e.target.value)}
                required
              >
                <option value="">Select variant</option>
                {productVariantsForModal.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.variant_name} ({v.sku}) — Current: {v.stock_quantity}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Movement Type" htmlFor="inv-type" required>
              <Select
                id="inv-type"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value)}
              >
                <option value="stock_in">Stock Addition (+)</option>
                <option value="stock_out">Stock Reduction (-)</option>
                <option value="damaged">Damaged Stock Adjustment (-)</option>
                <option value="manual_correction">Manual Correction (+/-)</option>
                <option value="return_restocked">Returned Item Restocked (+)</option>
              </Select>
            </Field>

            <Field
              label="Quantity Change"
              htmlFor="inv-qty"
              required
              hint={
                movementType === 'manual_correction'
                  ? 'Use positive (+) or negative (-) integer'
                  : 'Enter positive units; sign is applied automatically'
              }
            >
              <Input
                id="inv-qty"
                type="number"
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                placeholder="e.g. 10"
                required
              />
            </Field>
          </div>

          <Field label="Reference Code (Optional)" htmlFor="inv-ref">
            <Input
              id="inv-ref"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="e.g. PO-2026-042 or AUDIT-DEC"
            />
          </Field>

          <Field label="Reason (Audit Trail — Mandatory)" htmlFor="inv-reason" required>
            <Textarea
              id="inv-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why stock is being adjusted"
              required
            />
          </Field>
        </form>
      </Modal>
    </div>
  )
}
