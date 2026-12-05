import { useCallback, useEffect, useState } from 'react'
import { Archive, Plus } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, Skeleton } from '../../components/ui/FeedbackStates'
import { Field, Input, Select } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'

export function ProductVariantsManager({ product, canWrite = false, onChanged }) {
  const toast = useToast()
  const [attributes, setAttributes] = useState([])
  const [variants, setVariants] = useState([])
  const [loading, setLoading] = useState(true)

  // Quick add attribute value
  const [newValAttrId, setNewValAttrId] = useState('')
  const [newValText, setNewValText] = useState('')
  const [newValHex, setNewValHex] = useState('')
  const [addingAttrVal, setAddingAttrVal] = useState(false)

  // New variant form
  const [sku, setSku] = useState('')
  const [variantName, setVariantName] = useState('')
  const [mrpOverride, setMrpOverride] = useState('')
  const [sellingOverride, setSellingOverride] = useState('')
  const [initialStock, setInitialStock] = useState('0')
  const [lowThreshold, setLowThreshold] = useState('5')
  const [selectedOptions, setSelectedOptions] = useState({})
  const [creating, setCreating] = useState(false)

  const loadData = useCallback(async () => {
    if (!supabase || !product?.id) return
    setLoading(true)
    try {
      const [attrRes, varRes] = await Promise.all([
        supabase
          .from('attribute_definitions')
          .select('id, code, name, attribute_values(id, value, swatch_hex)')
          .eq('is_active', true)
          .order('display_order', { ascending: true }),
        supabase
          .from('product_variants')
          .select(
            '*, product_variant_options(attribute_value_id, attribute_values(value, swatch_hex, attribute_definitions(name)))',
          )
          .eq('product_id', product.id)
          .order('created_at', { ascending: true }),
      ])
      if (attrRes.error) throw attrRes.error
      if (varRes.error) throw varRes.error
      setAttributes(attrRes.data || [])
      setVariants(varRes.data || [])
      if (!newValAttrId && attrRes.data?.[0]?.id) {
        setNewValAttrId(attrRes.data[0].id)
      }
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Failed to load variants.'))
    } finally {
      setLoading(false)
    }
  }, [product?.id, newValAttrId, toast])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleAddAttributeValue = async (e) => {
    e.preventDefault()
    if (!newValAttrId || !newValText.trim()) return
    setAddingAttrVal(true)
    try {
      const payload = {
        attribute_id: newValAttrId,
        value: newValText.trim(),
        swatch_hex: newValHex.trim() || null,
      }
      const { error } = await supabase.from('attribute_values').insert(payload)
      if (error) throw error
      toast.success(`Option "${payload.value}" added.`)
      setNewValText('')
      setNewValHex('')
      await loadData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not add attribute option.'))
    } finally {
      setAddingAttrVal(false)
    }
  }

  const handleCreateVariant = async (e) => {
    e.preventDefault()
    const cleanSku = sku.trim().toUpperCase()
    const cleanName = variantName.trim()
    if (!cleanSku || !cleanName) {
      toast.error('Variant SKU and variant name are required.')
      return
    }
    const mrpNum = mrpOverride === '' ? null : Number(mrpOverride)
    const sellNum = sellingOverride === '' ? null : Number(sellingOverride)
    if (mrpNum !== null && sellNum !== null && sellNum > mrpNum) {
      toast.error('Variant selling price cannot exceed variant MRP.')
      return
    }
    const stockNum = Number(initialStock)
    if (!Number.isInteger(stockNum) || stockNum < 0) {
      toast.error('Initial stock must be a non-negative whole number.')
      return
    }

    setCreating(true)
    try {
      const { data: created, error } = await supabase
        .from('product_variants')
        .insert({
          product_id: product.id,
          sku: cleanSku,
          variant_name: cleanName,
          mrp_override: mrpNum,
          selling_price_override: sellNum,
          stock_quantity: stockNum,
          low_stock_threshold: Number(lowThreshold) || 5,
          is_active: true,
        })
        .select()
        .single()
      if (error) throw error

      const optionIds = Object.values(selectedOptions).filter(Boolean)
      if (optionIds.length > 0) {
        const { error: optErr } = await supabase
          .from('product_variant_options')
          .insert(optionIds.map((valId) => ({ variant_id: created.id, attribute_value_id: valId })))
        if (optErr) throw optErr
      }

      // Ensure parent product has_variants=true and sync aggregate stock
      const totalStock = variants
        .filter((v) => v.is_active && !v.archived_at)
        .reduce((acc, v) => acc + (v.stock_quantity || 0), 0) + stockNum

      await supabase
        .from('products')
        .update({ has_variants: true, stock_quantity: totalStock })
        .eq('id', product.id)

      await logAdminActivity('product_variant.created', 'product_variant', created.id, null, {
        product_id: product.id,
        sku: cleanSku,
        variant_name: cleanName,
        stock_quantity: stockNum,
      })

      toast.success(`Variant "${cleanName}" created.`)
      setSku('')
      setVariantName('')
      setMrpOverride('')
      setSellingOverride('')
      setInitialStock('0')
      setSelectedOptions({})
      await loadData()
      onChanged?.()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not create variant.'))
    } finally {
      setCreating(false)
    }
  }

  const toggleArchiveVariant = async (variant) => {
    const isArchived = Boolean(variant.archived_at)
    const { error } = await supabase
      .from('product_variants')
      .update({
        archived_at: isArchived ? null : new Date().toISOString(),
        is_active: isArchived,
      })
      .eq('id', variant.id)
    if (error) {
      toast.error(formatSupabaseError(error, 'Failed to update variant status.'))
    } else {
      await logAdminActivity(
        isArchived ? 'product_variant.restored' : 'product_variant.archived',
        'product_variant',
        variant.id,
      )
      toast.success(isArchived ? 'Variant restored.' : 'Variant archived safely.')
      await loadData()
      onChanged?.()
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {canWrite && (
        <>
          {/* Add reusable attribute option (e.g. Midnight Blue, 16GB, 512GB) */}
          <Card className="bg-[var(--color-surface-subtle)] p-4">
            <p className="mb-2 text-xs font-bold text-[var(--color-text-primary)]">
              1. Add Reusable Attribute Option (Colour, RAM, Storage, Model)
            </p>
            <form onSubmit={handleAddAttributeValue} className="grid gap-2.5 sm:grid-cols-4">
              <Select
                aria-label="Attribute type"
                value={newValAttrId}
                onChange={(e) => setNewValAttrId(e.target.value)}
              >
                {attributes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
              <Input
                value={newValText}
                onChange={(e) => setNewValText(e.target.value)}
                placeholder="Value (e.g. Obsidian Black, 16GB)"
              />
              <Input
                value={newValHex}
                onChange={(e) => setNewValHex(e.target.value)}
                placeholder="Swatch hex (optional #1769D2)"
              />
              <Button type="submit" variant="secondary" loading={addingAttrVal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Option
              </Button>
            </form>
          </Card>

          {/* Create variant */}
          <Card className="p-4">
            <p className="mb-3 text-xs font-bold text-[var(--color-text-primary)]">
              2. Create Product Variant
            </p>
            <form onSubmit={handleCreateVariant} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Variant SKU" htmlFor="var-sku" required>
                  <Input
                    id="var-sku"
                    value={sku}
                    onChange={(e) => setSku(e.target.value.toUpperCase())}
                    placeholder={`${product.sku}-BLK-256`}
                    required
                  />
                </Field>
                <Field label="Variant Label" htmlFor="var-name" required>
                  <Input
                    id="var-name"
                    value={variantName}
                    onChange={(e) => setVariantName(e.target.value)}
                    placeholder="e.g. Black / 8GB / 256GB"
                    required
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                {attributes.map((attr) => (
                  <Field key={attr.id} label={attr.name} htmlFor={`opt-${attr.id}`}>
                    <Select
                      id={`opt-${attr.id}`}
                      value={selectedOptions[attr.id] || ''}
                      onChange={(e) =>
                        setSelectedOptions((prev) => ({ ...prev, [attr.id]: e.target.value }))
                      }
                    >
                      <option value="">None</option>
                      {(attr.attribute_values || []).map((val) => (
                        <option key={val.id} value={val.id}>
                          {val.value}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="MRP Override (₹)" htmlFor="var-mrp" hint="Optional">
                  <Input
                    id="var-mrp"
                    type="number"
                    step="0.01"
                    min="0"
                    value={mrpOverride}
                    onChange={(e) => setMrpOverride(e.target.value)}
                    placeholder={String(product.mrp)}
                  />
                </Field>
                <Field label="Selling Override (₹)" htmlFor="var-sell" hint="Optional">
                  <Input
                    id="var-sell"
                    type="number"
                    step="0.01"
                    min="0"
                    value={sellingOverride}
                    onChange={(e) => setSellingOverride(e.target.value)}
                    placeholder={String(product.selling_price)}
                  />
                </Field>
                <Field label="Initial Stock" htmlFor="var-stock">
                  <Input
                    id="var-stock"
                    type="number"
                    min="0"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                  />
                </Field>
                <Field label="Low-Stock Alert" htmlFor="var-low">
                  <Input
                    id="var-low"
                    type="number"
                    min="0"
                    value={lowThreshold}
                    onChange={(e) => setLowThreshold(e.target.value)}
                  />
                </Field>
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="sm" loading={creating}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Variant
                </Button>
              </div>
            </form>
          </Card>
        </>
      )}

      {variants.length === 0 ? (
        <EmptyState
          title="No variants configured"
          description="Add colour, RAM, storage, or model variants above if this product is sold in multiple configurations."
        />
      ) : (
        <div className="space-y-2.5">
          {variants.map((v) => (
            <Card key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-[var(--color-text-primary)]">{v.variant_name}</p>
                  <Badge tone="neutral">{v.sku}</Badge>
                  {v.archived_at ? (
                    <Badge tone="danger">Archived</Badge>
                  ) : (
                    <Badge tone={v.stock_quantity === 0 ? 'danger' : v.stock_quantity <= v.low_stock_threshold ? 'warning' : 'success'}>
                      Stock: {v.stock_quantity}
                    </Badge>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-[var(--color-text-secondary)]">
                  <span>
                    Price:{' '}
                    <strong>{formatINR(v.selling_price_override ?? product.selling_price)}</strong>
                    {' / MRP '}
                    {formatINR(v.mrp_override ?? product.mrp)}
                  </span>
                  {(v.product_variant_options || []).map((opt) => (
                    <span
                      key={opt.attribute_value_id}
                      className="inline-flex items-center gap-1 rounded bg-[var(--color-surface-subtle)] px-2 py-0.5 text-[11px]"
                    >
                      {opt.attribute_values?.swatch_hex && (
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-black/20"
                          style={{ backgroundColor: opt.attribute_values.swatch_hex }}
                        />
                      )}
                      {opt.attribute_values?.attribute_definitions?.name}:{' '}
                      {opt.attribute_values?.value}
                    </span>
                  ))}
                </div>
              </div>
              {canWrite && (
                <Button variant="secondary" size="sm" onClick={() => toggleArchiveVariant(v)}>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  {v.archived_at ? 'Restore' : 'Archive'}
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
