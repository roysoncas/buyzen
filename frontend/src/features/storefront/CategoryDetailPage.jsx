import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { useI18n } from '../../lib/i18n'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'

export function CategoryDetailPage() {
  const { slug } = useParams()
  const { language } = useI18n()

  const [category, setCategory] = useState(null)
  const [parentCategory, setParentCategory] = useState(null)
  const [subcategories, setSubcategories] = useState([])
  const [products, setProducts] = useState([])
  const [sortBy, setSortBy] = useState('newest')
  const [brandFilter, setBrandFilter] = useState('')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!supabase || !slug) return
    setLoading(true)
    setError(null)
    try {
      const { data: cat, error: catErr } = await supabase
        .from('categories')
        .select('id, name, name_hi, slug, description, parent_id, image_url')
        .eq('slug', slug)
        .eq('is_active', true)
        .maybeSingle()

      if (catErr) throw catErr
      if (!cat) {
        setCategory(null)
        setProducts([])
        setLoading(false)
        return
      }

      const [parentRes, childrenRes] = await Promise.all([
        cat.parent_id
          ? supabase
              .from('categories')
              .select('id, name, name_hi, slug')
              .eq('id', cat.parent_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('categories')
          .select('id, name, name_hi, slug')
          .eq('parent_id', cat.id)
          .eq('is_active', true)
          .order('display_order', { ascending: true }),
      ])

      const childList = childrenRes.data || []
      const targetCategoryIds = [cat.id, ...childList.map((c) => c.id)]

      const { data: prodData, error: prodErr } = await supabase
        .from('products')
        .select(PRODUCT_CARD_SELECT)
        .eq('status', 'active')
        .is('archived_at', null)
        .in('category_id', targetCategoryIds)
        .order('created_at', { ascending: false })

      if (prodErr) throw prodErr
      const enriched = await attachReviewSummaries(prodData || [])

      setCategory(cat)
      setParentCategory(parentRes.data || null)
      setSubcategories(childList)
      setProducts(enriched)
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load category products.'))
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    setBrandFilter('')
    setInStockOnly(false)
    void load()
  }, [load])

  const availableBrands = useMemo(() => {
    const map = new Map()
    for (const p of products) {
      if (p.brands?.slug) map.set(p.brands.slug, p.brands.name)
    }
    return Array.from(map.entries()).map(([s, name]) => ({ slug: s, name }))
  }, [products])

  const filtered = useMemo(() => {
    let list = [...products]
    if (brandFilter) list = list.filter((p) => p.brands?.slug === brandFilter)
    if (inStockOnly) list = list.filter((p) => (p.stock_quantity ?? 0) > 0)

    if (sortBy === 'price_asc') list.sort((a, b) => Number(a.selling_price) - Number(b.selling_price))
    else if (sortBy === 'price_desc') list.sort((a, b) => Number(b.selling_price) - Number(a.selling_price))
    else if (sortBy === 'discount_desc') {
      const pct = (p) => (Number(p.mrp) > Number(p.selling_price) ? (Number(p.mrp) - Number(p.selling_price)) / Number(p.mrp) : 0)
      list.sort((a, b) => pct(b) - pct(a))
    }
    return list
  }, [products, brandFilter, inStockOnly, sortBy])

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-6 px-4 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/categories" className="hover:text-[var(--color-brand-primary)]">Categories</Link>
        {parentCategory && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link to={`/category/${parentCategory.slug}`} className="hover:text-[var(--color-brand-primary)]">
              {language === 'hi' && parentCategory.name_hi ? parentCategory.name_hi : parentCategory.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">
          {category ? (language === 'hi' && category.name_hi ? category.name_hi : category.name) : slug}
        </span>
      </nav>

      {error && <ErrorState title="Could not load category" description={error} onRetry={load} />}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-80 w-full" />)}
          </div>
        </div>
      ) : !category ? (
        <EmptyState
          title="Category not found"
          description="This category is either inactive or does not exist."
        />
      ) : (
        <>
          <Card className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              {category.image_url && (
                <img
                  src={category.image_url}
                  alt={category.name}
                  className="h-16 w-16 rounded-2xl object-cover"
                />
              )}
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {language === 'hi' && category.name_hi ? category.name_hi : category.name}
                </h1>
                {category.description && (
                  <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
                    {category.description}
                  </p>
                )}
              </div>
            </div>
            <p className="text-xs font-semibold text-[var(--color-text-muted)]">
              {filtered.length} product{filtered.length === 1 ? '' : 's'}
            </p>
          </Card>

          {subcategories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--color-text-muted)] uppercase">Subcategories:</span>
              {subcategories.map((sub) => (
                <Link
                  key={sub.id}
                  to={`/category/${encodeURIComponent(sub.slug)}`}
                  className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-solid)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)]"
                >
                  {language === 'hi' && sub.name_hi ? sub.name_hi : sub.name}
                </Link>
              ))}
            </div>
          )}

          {/* Filter & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              {availableBrands.length > 1 && (
                <select
                  aria-label="Filter by brand"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 text-xs font-semibold"
                >
                  <option value="">All Brands</option>
                  {availableBrands.map((b) => (
                    <option key={b.slug} value={b.slug}>{b.name}</option>
                  ))}
                </select>
              )}

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                />
                In stock only
              </label>
            </div>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 text-xs font-semibold"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="discount_desc">Discount: High to Low</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No products in this category yet"
              description="Try clearing filters or browsing another electronics category."
            />
          ) : (
            <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
