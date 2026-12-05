import { supabase } from '../../../lib/supabaseClient'

export const PRODUCT_CARD_SELECT =
  'id, sku, name, slug, short_description, mrp, selling_price, discount_percent, stock_quantity, low_stock_threshold, has_variants, specifications, warranty_info, created_at, brands(id, name, slug, logo_url), categories(id, name, slug, parent_id), product_images(id, public_url, alt_text, is_primary, display_order, variant_id)'

/**
 * Fetch genuine review summaries (avg + count) for a list of product IDs.
 * Fails gracefully if product_reviews table is not migrated yet.
 */
export async function fetchReviewSummaries(productIds = []) {
  if (!supabase || productIds.length === 0) return new Map()
  try {
    const { data, error } = await supabase
      .from('product_reviews')
      .select('product_id, rating')
      .in('product_id', productIds)
      .eq('is_approved', true)

    if (error || !data) return new Map()

    const buckets = new Map()
    for (const row of data) {
      const cur = buckets.get(row.product_id) || { sum: 0, count: 0 }
      cur.sum += Number(row.rating) || 0
      cur.count += 1
      buckets.set(row.product_id, cur)
    }

    const result = new Map()
    for (const [pid, b] of buckets.entries()) {
      result.set(pid, {
        average: Number((b.sum / b.count).toFixed(1)),
        count: b.count,
      })
    }
    return result
  } catch {
    return new Map()
  }
}

export async function attachReviewSummaries(products = []) {
  if (!products.length) return []
  const map = await fetchReviewSummaries(products.map((p) => p.id))
  return products.map((p) => ({
    ...p,
    reviewSummary: map.get(p.id) || null,
  }))
}

export async function fetchSearchSuggestions(term) {
  const clean = term.trim()
  if (!supabase || clean.length < 2) return []
  const { data, error } = await supabase
    .from('products')
    .select('id, name, slug, selling_price, brands(name), product_images(public_url, is_primary)')
    .eq('status', 'active')
    .is('archived_at', null)
    .ilike('name', `%${clean}%`)
    .limit(6)
  if (error) return []
  return data || []
}
