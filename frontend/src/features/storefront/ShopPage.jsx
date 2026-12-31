import { useCallback, useEffect, useMemo, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select } from '../../components/ui/FormFields'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'

export function ShopPage() {
  const location = useLocation()
  const isSearchPage = location.pathname === '/search'
  const [searchParams, setSearchParams] = useSearchParams()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [categorySlug, setCategorySlug] = useState(searchParams.get('cat') || 'all')
  const [brandSlug, setBrandSlug] = useState(searchParams.get('brand') || 'all')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [minRating, setMinRating] = useState('')
  const [specFilter, setSpecFilter] = useState('')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [sortBy, setSortBy] = useState('newest')
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  useEffect(() => {
    setQuery(searchParams.get('q') || '')
    setCategorySlug(searchParams.get('cat') || 'all')
    setBrandSlug(searchParams.get('brand') || 'all')
  }, [searchParams])

  const loadCatalogue = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [prodRes, catRes, brandRes] = await Promise.all([
        supabase
          .from('products')
          .select(PRODUCT_CARD_SELECT)
          .eq('status', 'active')
          .is('archived_at', null)
          .order('created_at', { ascending: false }),
        supabase
          .from('categories')
          .select('id, name, slug, parent_id')
          .eq('is_active', true)
          .order('display_order'),
        supabase.from('brands').select('id, name, slug').eq('is_active', true).order('name'),
      ])
      if (prodRes.error) throw prodRes.error
      const enriched = await attachReviewSummaries(prodRes.data || [])
      setProducts(enriched)
      setCategories(catRes.data || [])
      setBrands(brandRes.data || [])
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load products.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCatalogue()
  }, [loadCatalogue])

  const catBySlug = useMemo(() => new Map(categories.map((c) => [c.slug, c])), [categories])
  const anyRatingsExist = useMemo(() => products.some((p) => p.reviewSummary?.count > 0), [products])

  // Derive top common technical spec values from catalogue for dynamic attribute filtering
  const specChoices = useMemo(() => {
    const counts = new Map()
    for (const p of products) {
      const specs = p.specifications && typeof p.specifications === 'object' ? p.specifications : {}
      for (const [k, v] of Object.entries(specs)) {
        const val = String(v || '').trim()
        if (!val || val.length > 28) continue
        const pair = `${k}: ${val}`
        counts.set(pair, (counts.get(pair) || 0) + 1)
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([pair]) => pair)
  }, [products])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const selectedCat = categorySlug !== 'all' ? catBySlug.get(categorySlug) : null

    const list = products.filter((p) => {
      if (q) {
        const specText = Object.entries(p.specifications || {})
          .map(([k, v]) => `${k} ${v}`)
          .join(' ')
        const hay = `${p.name} ${p.sku} ${p.brands?.name || ''} ${p.categories?.name || ''} ${p.short_description || ''} ${specText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      if (selectedCat) {
        const pCat = p.categories
        if (!pCat) return false
        const matchesSelf = pCat.id === selectedCat.id
        const matchesChild = pCat.parent_id === selectedCat.id
        if (!matchesSelf && !matchesChild) return false
      }
      if (brandSlug !== 'all' && p.brands?.slug !== brandSlug) return false
      if (inStockOnly && (p.stock_quantity ?? 0) <= 0) return false
      if (minPrice !== '' && Number.isFinite(Number(minPrice)) && Number(p.selling_price) < Number(minPrice)) {
        return false
      }
      if (maxPrice !== '' && Number.isFinite(Number(maxPrice)) && Number(p.selling_price) > Number(maxPrice)) {
        return false
      }
      if (minRating !== '' && (!p.reviewSummary || p.reviewSummary.average < Number(minRating))) {
        return false
      }
      if (specFilter) {
        const specs = p.specifications || {}
        const matchesSpec = Object.entries(specs).some(([k, v]) => `${k}: ${String(v).trim()}` === specFilter)
        if (!matchesSpec) return false
      }
      return true
    })

    const sorted = [...list]
    if (sortBy === 'price_asc') sorted.sort((a, b) => Number(a.selling_price) - Number(b.selling_price))
    else if (sortBy === 'price_desc') sorted.sort((a, b) => Number(b.selling_price) - Number(a.selling_price))
    else if (sortBy === 'discount') {
      const pct = (p) =>
        Number(p.mrp) > Number(p.selling_price)
          ? (Number(p.mrp) - Number(p.selling_price)) / Number(p.mrp)
          : 0
      sorted.sort((a, b) => pct(b) - pct(a))
    } else if (sortBy === 'rating_desc') {
      sorted.sort((a, b) => (b.reviewSummary?.average || 0) - (a.reviewSummary?.average || 0))
    }
    return sorted
  }, [
    products,
    query,
    categorySlug,
    brandSlug,
    inStockOnly,
    minPrice,
    maxPrice,
    minRating,
    specFilter,
    sortBy,
    catBySlug,
  ])

  const resetFilters = () => {
    setQuery('')
    setCategorySlug('all')
    setBrandSlug('all')
    setMinPrice('')
    setMaxPrice('')
    setMinRating('')
    setSpecFilter('')
    setInStockOnly(false)
    setSortBy('newest')
    setSearchParams({})
  }

  const activeFilterCount = [
    query.trim(),
    categorySlug !== 'all' ? categorySlug : '',
    brandSlug !== 'all' ? brandSlug : '',
    minPrice,
    maxPrice,
    minRating,
    specFilter,
    inStockOnly ? 'stock' : '',
  ].filter(Boolean).length

  const filterForm = (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Field label="Search" htmlFor="shop-q">
          <Input
            id="shop-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, SKU, brand, spec…"
          />
        </Field>

        <Field label="Category / Subcategory" htmlFor="shop-cat">
          <Select id="shop-cat" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.parent_id ? `↳ ${c.name}` : c.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Brand" htmlFor="shop-brand">
          <Select id="shop-brand" value={brandSlug} onChange={(e) => setBrandSlug(e.target.value)}>
            <option value="all">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Min Price (₹)" htmlFor="shop-min">
          <Input
            id="shop-min"
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="0"
          />
        </Field>

        <Field label="Max Price (₹)" htmlFor="shop-max">
          <Input
            id="shop-max"
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="e.g. 50000"
          />
        </Field>

        <div className="flex flex-col justify-end gap-2">
          {anyRatingsExist && (
            <Select
              aria-label="Minimum rating"
              value={minRating}
              onChange={(e) => setMinRating(e.target.value)}
            >
              <option value="">Any Rating</option>
              <option value="4">4★ &amp; above</option>
              <option value="3">3★ &amp; above</option>
            </Select>
          )}
          <Checkbox
            id="shop-instock"
            label="In stock only"
            checked={inStockOnly}
            onChange={setInStockOnly}
          />
          <Button variant="ghost" size="sm" onClick={resetFilters} className="justify-start">
            <X className="h-3.5 w-3.5" />
            Reset filters
          </Button>
        </div>
      </div>

      {specChoices.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-border)] pt-3">
          <span className="mr-1 text-[11px] font-bold tracking-wider text-[var(--color-text-muted)] uppercase">
            Specs:
          </span>
          {specChoices.map((pair) => {
            const active = specFilter === pair
            return (
              <button
                key={pair}
                type="button"
                onClick={() => setSpecFilter(active ? '' : pair)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-brand-primary)]'
                }`}
              >
                {pair}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {isSearchPage && query.trim()
              ? `Search Results for "${query.trim()}"`
              : 'Shop Electronics'}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Showing {filtered.length} of {products.length} verified products in INR (₹)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Button>

          <Select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-auto min-w-44"
          >
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Highest Discount</option>
            {anyRatingsExist && <option value="rating_desc">Customer Rating</option>}
          </Select>
        </div>
      </div>

      {/* Desktop Filter Bar */}
      <Card spotlight={false} className="mb-6 hidden p-4 lg:block">
        {filterForm}
      </Card>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Product filters">
          <div
            className="buyzen-backdrop-enter fixed inset-0 bg-black/65 backdrop-blur-xs"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="buyzen-modal-enter fixed inset-x-3 bottom-3 max-h-[85vh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] p-5 shadow-[var(--shadow-drawer)]">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <h2 className="font-display text-base font-bold">Filter Products</h2>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border)] hover:border-[var(--color-brand-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterForm}
            <Button
              variant="primary"
              size="md"
              className="mt-4 w-full"
              onClick={() => setMobileFiltersOpen(false)}
            >
              Show {filtered.length} Results
            </Button>
          </div>
        </div>
      )}

      {error && <ErrorState description={error} onRetry={loadCatalogue} />}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-84 w-full" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="No active products visible for customer accounts yet"
          description="If you are viewing as a normal customer or guest, run phase2_customer_migration.sql in Supabase Dashboard → SQL Editor to enable public storefront read-only RLS policies."
          action={
            <Button variant="secondary" size="sm" onClick={loadCatalogue}>
              Refresh Catalogue
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching electronics found"
          description="Try clearing a filter or searching with another brand, specification, or category name."
          action={
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              <SlidersHorizontal className="h-4 w-4" />
              Clear all filters
            </Button>
          }
        />
      ) : (
        <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  )
}
