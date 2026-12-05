import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Gamepad2,
  Headphones,
  Keyboard,
  Laptop,
  PackageCheck,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  Watch,
  Wifi,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { formatINR } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'
import { getPrimaryImage, useStore } from './StoreContext'

const CAT_ICONS = {
  mobiles: Smartphone,
  computers: Laptop,
  'computer-accessories': Keyboard,
  gaming: Gamepad2,
  audio: Headphones,
  'smart-devices': Watch,
  networking: Wifi,
}

export function StoreHomePage() {
  const { language } = useI18n()
  const { recentIds } = useStore()

  const [categories, setCategories] = useState([])
  const [brands, setBrands] = useState([])
  const [products, setProducts] = useState([])
  const [banners, setBanners] = useState([])
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [slideIdx, setSlideIdx] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ? true
      : false,
  )

  const loadStorefront = useCallback(async () => {
    if (!supabase) {
      setError('Supabase environment is not configured.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [catRes, brandRes, prodRes, banRes, coupRes] = await Promise.all([
        supabase
          .from('categories')
          .select('id, name, name_hi, slug, parent_id, image_url, display_order')
          .is('parent_id', null)
          .eq('is_active', true)
          .order('display_order', { ascending: true }),
        supabase
          .from('brands')
          .select('id, name, slug, logo_url, description')
          .eq('is_active', true)
          .order('name', { ascending: true })
          .limit(12),
        supabase
          .from('products')
          .select(PRODUCT_CARD_SELECT)
          .eq('status', 'active')
          .is('archived_at', null)
          .order('created_at', { ascending: false })
          .limit(24),
        supabase
          .from('homepage_banners')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .limit(5),
        supabase
          .from('coupons')
          .select('id, code, description, discount_type, discount_value, min_cart_amount, max_discount_amount, ends_at')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(4),
      ])

      if (prodRes.error) throw prodRes.error
      const now = Date.now()
      const activeBanners = (banRes.data || []).filter((b) => {
        if (b.starts_at && new Date(b.starts_at).getTime() > now) return false
        if (b.ends_at && new Date(b.ends_at).getTime() < now) return false
        return true
      })
      const activeCoupons = (coupRes.error ? [] : coupRes.data || []).filter((c) => {
        if (c.ends_at && new Date(c.ends_at).getTime() < now) return false
        return true
      })

      const enrichedProducts = await attachReviewSummaries(prodRes.data || [])
      setCategories(catRes.data || [])
      setBrands(brandRes.data || [])
      setProducts(enrichedProducts)
      setBanners(activeBanners)
      setCoupons(activeCoupons)
    } catch (err) {
      setError(
        formatSupabaseError(
          err,
          'Could not load storefront catalogue. If viewing as a guest, execute phase2_customer_migration.sql in Supabase SQL Editor.',
        ),
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStorefront()
  }, [loadStorefront])

  const heroProducts = products.filter((p) => getPrimaryImage(p)).slice(0, 3)

  // Build slides from scheduled active banners, or default flagship slide
  const slides =
    banners.length > 0
      ? banners.map((b) => ({
          id: b.id,
          eyebrow: b.placement?.replace('_', ' ') || 'Featured Campaign',
          title: b.title,
          subtitle: b.subtitle,
          ctaLabel: 'Explore Offer',
          ctaTo: b.destination_url || '/shop',
          imageUrl: b.image_url,
          mobileImageUrl: b.mobile_image_url,
          altText: b.alt_text || b.title,
        }))
      : [
          {
            id: 'default-flagship',
            eyebrow:
              language === 'hi'
                ? 'मल्टी-ब्रांड इलेक्ट्रॉनिक्स · भारत'
                : 'Multi-Brand Electronics · India',
            title:
              language === 'hi'
                ? 'स्मार्ट खरीदारी। बेहतर जीवन।'
                : 'Shop Smarter. Live Better.',
            subtitle:
              language === 'hi'
                ? 'स्मार्टफोन, लैपटॉप, गेमिंग, ऑडियो और नेटवर्किंग — पारदर्शी भारतीय कीमतों (₹) और असली स्टॉक के साथ।'
                : 'Flagship smartphones, OLED laptops, precision gaming peripherals, wireless audio, and networking gear — curated in INR (₹) with live stock availability.',
            ctaLabel: language === 'hi' ? 'अभी खरीदें' : 'Shop Electronics',
            ctaTo: '/shop',
            imageUrl: null,
          },
        ]

  const currentSlide = slides[slideIdx % slides.length] || slides[0]

  useEffect(() => {
    if (slides.length <= 1 || carouselPaused) return
    const interval = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length)
    }, 6500)
    return () => window.clearInterval(interval)
  }, [slides.length, carouselPaused])

  const discountedProducts = products
    .filter((p) => Number(p.mrp) > Number(p.selling_price) && (p.stock_quantity ?? 0) > 0)
    .sort((a, b) => {
      const pctA = (Number(a.mrp) - Number(a.selling_price)) / Number(a.mrp)
      const pctB = (Number(b.mrp) - Number(b.selling_price)) / Number(b.mrp)
      return pctB - pctA
    })
    .slice(0, 4)

  const newArrivals = products.slice(0, 8)
  const trendingProducts = products.slice(8, 16).length > 0 ? products.slice(8, 16) : products.slice(0, 8)

  const recentProducts = recentIds
    .map((id) => products.find((p) => p.id === id))
    .filter(Boolean)
    .slice(0, 4)

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-14 px-4 pt-6 sm:px-6">
      {/* 1. ACCESSIBLE HERO CAMPAIGN CAROUSEL */}
      <section aria-roledescription="carousel" aria-label="Featured BUYZEN campaigns" className="buyzen-border-beam">
        <div className="buyzen-bento-hero relative overflow-hidden rounded-[22.5px] px-6 py-10 text-white sm:px-10 sm:py-14">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-bold tracking-[0.12em] text-sky-200 uppercase backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {currentSlide.eyebrow}
              </div>

              <h1 className="buyzen-gradient-text mt-4 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-[54px]">
                {currentSlide.title}
              </h1>

              {currentSlide.subtitle && (
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
                  {currentSlide.subtitle}
                </p>
              )}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to={currentSlide.ctaTo}>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="!rounded-full !border-transparent !bg-white !px-7 !text-[#071326] hover:!bg-sky-50"
                  >
                    {currentSlide.ctaLabel}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link
                  to="/deals"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition-all hover:bg-white/20"
                >
                  View Deals
                </Link>
              </div>

              {slides.length > 1 && (
                <div className="mt-7 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {slides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Go to slide ${idx + 1}`}
                        aria-current={idx === slideIdx % slides.length ? 'true' : undefined}
                        onClick={() => setSlideIdx(idx)}
                        className={`h-2 cursor-pointer rounded-full transition-all ${
                          idx === slideIdx % slides.length ? 'w-6 bg-sky-300' : 'w-2 bg-white/35 hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Next slide"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={carouselPaused ? 'Play carousel' : 'Pause carousel'}
                    onClick={() => setCarouselPaused((p) => !p)}
                    className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 hover:bg-white/20"
                  >
                    {carouselPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Right Visual Stage */}
            <div className="lg:col-span-6">
              {currentSlide.imageUrl ? (
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-white/10 shadow-2xl">
                  <picture>
                    {currentSlide.mobileImageUrl && (
                      <source media="(max-width: 640px)" srcSet={currentSlide.mobileImageUrl} />
                    )}
                    <img
                      src={currentSlide.imageUrl}
                      alt={currentSlide.altText}
                      className="h-72 w-full object-cover sm:h-80"
                    />
                  </picture>
                </div>
              ) : heroProducts.length > 0 ? (
                <div className="buyzen-stagger grid grid-cols-3 gap-3">
                  {heroProducts.map((p, idx) => (
                    <Link
                      key={p.id}
                      to={`/product/${p.slug}`}
                      className={`group flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md transition-all duration-300 hover:-translate-y-1.5 hover:bg-white/18 ${
                        idx === 1 ? 'sm:-translate-y-2' : ''
                      }`}
                    >
                      <div className="flex aspect-square items-center justify-center rounded-xl bg-white p-2.5">
                        <img
                          src={getPrimaryImage(p)}
                          alt={p.name}
                          className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="mt-2.5">
                        <p className="truncate text-[10px] font-bold tracking-wider text-sky-300 uppercase">
                          {p.brands?.name}
                        </p>
                        <p className="line-clamp-1 text-xs font-bold text-white">{p.name}</p>
                        <p className="tabular-nums mt-0.5 text-xs font-extrabold text-sky-200">
                          {formatINR(p.selling_price)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/15 bg-white/8 p-8 text-center text-sm text-slate-300">
                  Featured electronics will appear here once products are live.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {error && <ErrorState title="Storefront catalogue unavailable" description={error} onRetry={loadStorefront} />}

      {/* 2. SHOP BY CATEGORY */}
      <section>
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {language === 'hi' ? 'श्रेणी के अनुसार खरीदें' : 'Shop by Category'}
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Explore all 7 core BUYZEN electronics departments
            </p>
          </div>
          <Link
            to="/categories"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
          >
            All categories
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full" />
            ))}
          </div>
        ) : (
          <div className="buyzen-stagger grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-7">
            {categories.map((cat) => {
              const Icon = CAT_ICONS[cat.slug] || Cpu
              return (
                <Link key={cat.id} to={`/category/${encodeURIComponent(cat.slug)}`}>
                  <Card hover className="group flex h-full flex-col items-center justify-center p-4 text-center">
                    {cat.image_url ? (
                      <img
                        src={cat.image_url}
                        alt={cat.name}
                        className="h-12 w-12 rounded-2xl object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)] transition-all duration-300 ease-[var(--ease-spring)] group-hover:scale-110 group-hover:bg-[var(--color-brand-primary)] group-hover:text-white">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                    <span className="mt-3 text-xs font-bold text-[var(--color-text-primary)] sm:text-sm">
                      {language === 'hi' && cat.name_hi ? cat.name_hi : cat.name}
                    </span>
                  </Card>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* 3. FEATURED COLLECTIONS */}
      <section className="buyzen-stagger grid gap-4 md:grid-cols-3">
        {[
          {
            eyebrow: 'MOBILES & WEARABLES',
            title: 'Flagship Phones & Watches',
            copy: '5G smartphones, tablets, and smartwatches from top brands.',
            to: '/category/mobiles',
            gradient: 'from-[#0b1f3f] via-[#133b7c] to-[#1d4ed8]',
          },
          {
            eyebrow: 'WORK & CREATE',
            title: 'OLED Laptops & 4K Displays',
            copy: 'Color-accurate ProArt monitors, laptops, and ergonomic peripherals.',
            to: '/category/computers',
            gradient: 'from-[#0f172a] via-[#1e293b] to-[#0f3d5e]',
          },
          {
            eyebrow: 'PLAY & LISTEN',
            title: 'Gaming Gear & ANC Audio',
            copy: 'RTX gaming laptops, wireless controllers, and noise-cancelling audio.',
            to: '/category/gaming',
            gradient: 'from-[#111827] via-[#1e1b4b] to-[#1d4ed8]',
          },
        ].map((col) => (
          <Link
            key={col.title}
            to={col.to}
            className={`group relative flex flex-col justify-between overflow-hidden rounded-[22px] bg-gradient-to-br p-6 text-white shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-card-hover)] ${col.gradient}`}
          >
            <div>
              <p className="text-[10.5px] font-bold tracking-[0.14em] text-sky-300 uppercase">
                {col.eyebrow}
              </p>
              <h3 className="mt-2 text-xl font-extrabold">{col.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{col.copy}</p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-white">
              Explore collection
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        ))}
      </section>

      {/* 4. ACTIVE DEALS & COUPONS (Only shown when real coupons or real discounts exist) */}
      {(coupons.length > 0 || discountedProducts.length > 0) && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Active Deals &amp; Offers
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Verified markdowns where Selling Price is lower than MRP, plus active store coupons
              </p>
            </div>
            <Link
              to="/deals"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
            >
              All deals
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          {coupons.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {coupons.map((c) => (
                <Card key={c.id} className="flex items-center justify-between gap-3 border-dashed p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" />
                      <span className="font-mono text-sm font-extrabold">{c.code}</span>
                    </div>
                    <p className="mt-1 line-clamp-1 text-xs text-[var(--color-text-secondary)]">
                      {c.discount_type === 'percentage'
                        ? `${c.discount_value}% OFF`
                        : `${formatINR(c.discount_value)} OFF`}
                      {c.min_cart_amount > 0 ? ` · Min ${formatINR(c.min_cart_amount)}` : ''}
                    </p>
                  </div>
                  <Badge tone="brand">Active</Badge>
                </Card>
              ))}
            </div>
          )}

          {discountedProducts.length > 0 && (
            <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {discountedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. NEW ARRIVALS */}
      <section>
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {language === 'hi' ? 'नए उत्पाद' : 'New Arrivals'}
            </h2>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Latest electronics added to BUYZEN live inventory ({products.length} active items)
            </p>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
          >
            Browse all
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-84 w-full" />
            ))}
          </div>
        ) : newArrivals.length === 0 ? (
          <EmptyState
            title="No active products visible yet"
            description="Ensure active products exist in Admin Panel and phase2_customer_migration.sql has been executed in Supabase."
          />
        ) : (
          <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 6. TRENDING ELECTRONICS (Next catalogue slice) */}
      {!loading && products.length > 8 && (
        <section>
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {language === 'hi' ? 'लोकप्रिय इलेक्ट्रॉनिक्स' : 'More Electronics to Explore'}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Curated hardware across laptops, audio, gaming, wearables &amp; networking
              </p>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-primary)] hover:underline"
            >
              Shop full catalogue
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {trendingProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 7. FEATURED BRANDS */}
      {brands.length > 0 && (
        <section>
          <div className="mb-5 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Featured Brands</h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Browse genuine electronics by official manufacturer
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
            {brands.map((brand) => (
              <Link key={brand.id} to={`/brand/${encodeURIComponent(brand.slug)}`}>
                <Card hover className="flex h-24 flex-col items-center justify-center p-4 text-center">
                  {brand.logo_url ? (
                    <img
                      src={brand.logo_url}
                      alt={brand.name}
                      className="max-h-9 max-w-[110px] object-contain"
                    />
                  ) : (
                    <span className="text-lg font-extrabold tracking-tight text-[var(--color-text-primary)]">
                      {brand.name}
                    </span>
                  )}
                  {brand.logo_url && (
                    <span className="mt-1.5 text-[11px] font-semibold text-[var(--color-text-muted)]">
                      {brand.name}
                    </span>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 8. RECENTLY VIEWED */}
      {recentProducts.length > 0 && (
        <section>
          <h2 className="mb-5 text-xl font-extrabold tracking-tight">Recently Viewed</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {recentProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 9. 4-COLUMN TRUST & SERVICE BENEFITS */}
      <section aria-label="BUYZEN commitments" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Truck,
            title: 'India-Wide Shipping',
            desc: 'Configured delivery charges shown clearly before placing any order.',
          },
          {
            icon: ShieldCheck,
            title: 'Server-Verified Pricing',
            desc: 'Every price, coupon, tax, and stock count is verified in PostgreSQL.',
          },
          {
            icon: RotateCcw,
            title: 'Transparent Orders',
            desc: 'Track status updates, self-cancel eligible orders, or request returns.',
          },
          {
            icon: PackageCheck,
            title: 'Own Verified Inventory',
            desc: 'Direct multi-brand stock across 7 core electronics categories.',
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.title} hover className="flex items-start gap-3.5 p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.desc}
                </p>
              </div>
            </Card>
          )
        })}
      </section>
    </div>
  )
}
