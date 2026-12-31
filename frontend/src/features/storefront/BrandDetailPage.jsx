import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'

export function BrandDetailPage() {
  const { slug } = useParams()
  const [brand, setBrand] = useState(null)
  const [products, setProducts] = useState([])
  const [sortBy, setSortBy] = useState('newest')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    if (!supabase || !slug) return
    setLoading(true)
    setError(null)
    try {
      const { data: brandRow, error: brandErr } = await supabase
        .from('brands')
        .select('id, name, slug, logo_url, description')
        .eq('slug', slug)
        .eq('is_active', true)
        .maybeSingle()

      if (brandErr) throw brandErr
      if (!brandRow) {
        setBrand(null)
        setProducts([])
        setLoading(false)
        return
      }

      const { data: prodData, error: prodErr } = await supabase
        .from('products')
        .select(PRODUCT_CARD_SELECT)
        .eq('status', 'active')
        .is('archived_at', null)
        .eq('brand_id', brandRow.id)
        .order('created_at', { ascending: false })

      if (prodErr) throw prodErr
      setBrand(brandRow)
      setProducts(await attachReviewSummaries(prodData || []))
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load brand products.'))
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    let list = [...products]
    if (inStockOnly) list = list.filter((p) => (p.stock_quantity ?? 0) > 0)
    if (sortBy === 'price_asc') list.sort((a, b) => Number(a.selling_price) - Number(b.selling_price))
    else if (sortBy === 'price_desc') list.sort((a, b) => Number(b.selling_price) - Number(a.selling_price))
    return list
  }, [products, inStockOnly, sortBy])

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-6 px-4 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/shop" className="hover:text-[var(--color-brand-primary)]">Shop</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">{brand?.name || slug}</span>
      </nav>

      {error && <ErrorState title="Could not load brand" description={error} onRetry={load} />}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-80 w-full" />)}
          </div>
        </div>
      ) : !brand ? (
        <EmptyState title="Brand not found" description="This brand is either inactive or does not exist." />
      ) : (
        <>
          <Card className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
            <div className="flex items-center gap-4">
              {brand.logo_url ? (
                <div className="flex h-16 w-24 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-studio-bay)] p-2">
                  <img src={brand.logo_url} alt={brand.name} className="max-h-full max-w-full object-contain mix-blend-multiply" />
                </div>
              ) : (
                <div className="font-display flex h-14 w-14 items-center justify-center rounded-[var(--radius-md)] border border-[var(--color-brand-soft-border)] bg-[var(--color-brand-soft)] text-xl font-bold text-[var(--color-brand-primary)]">
                  {brand.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{brand.name}</h1>
                {brand.description && (
                  <p className="mt-1 max-w-2xl text-sm text-[var(--color-text-secondary)]">
                    {brand.description}
                  </p>
                )}
              </div>
            </div>
            <p className="text-xs font-semibold text-[var(--color-text-muted)]">
              {filtered.length} product{filtered.length === 1 ? '' : 's'}
            </p>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-solid)] px-4 py-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
              />
              In stock only
            </label>
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 text-xs font-semibold"
            >
              <option value="newest">Sort: Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState title={`No active ${brand.name} products`} description="Check back soon or explore other brands." />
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
