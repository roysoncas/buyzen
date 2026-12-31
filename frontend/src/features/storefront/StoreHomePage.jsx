import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Gamepad2,
  Headphones,
  Keyboard,
  Laptop,
  PackageCheck,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
  Watch,
  Wifi,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { useToast } from '../../hooks/useToast'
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
  const { recentIds, addToCart } = useStore()
  const toast = useToast()

  const [categories, setCategories] = useState([])
  const [brands, setBrands] = useState([])
  const [products, setProducts] = useState([])
  const [banners, setBanners] = useState([])
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [copiedCode, setCopiedCode] = useState(null)

  const [slideIdx, setSlideIdx] = useState(0)
  const [carouselPaused, setCarouselPaused] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ? true
      : false,
  )

  const catStripRef = useRef(null)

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
  const heroPrimary = heroProducts[0] || null
  const heroSecondary = heroProducts.slice(1, 3)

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
                : 'Precision Hardware. Built for India.',
            subtitle:
              language === 'hi'
                ? 'स्मार्टफोन, OLED लैपटॉप, गेमिंग, वायरलेस ऑडियो और नेटवर्किंग — पारदर्शी भारतीय कीमतों (₹) और लाइव स्टॉक के साथ।'
                : 'Smartphones, OLED laptops, gaming peripherals, wireless audio, motherboards & networking gear — verified INR (₹) pricing with live warehouse stock.',
            ctaLabel: language === 'hi' ? 'कैटलॉग देखें' : 'Shop Catalogue',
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

  const scrollCategoryStrip = (direction) => {
    const el = catStripRef.current
    if (!el) return
    el.scrollBy({ left: direction * 260, behavior: 'smooth' })
  }

  const handleCopyCoupon = async (code) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      toast.success(`Coupon ${code} copied`)
      window.setTimeout(() => setCopiedCode(null), 1800)
    } catch {
      toast.info(`Use code ${code} at checkout`)
    }
  }

  const padIndex = (i) => String(i + 1).padStart(2, '0')
  const inStockCount = products.filter((p) => Number(p.stock_quantity ?? 0) > 0).length

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-16 px-4 pt-6 sm:px-6">
      {/* ====================================================================
          1. ASYMMETRIC SPLIT EDITORIAL HERO (Blueprint Grid + Titanium Stack)
          ==================================================================== */}
      <section
        aria-roledescription="carousel"
        aria-label="Featured BUYZEN campaigns"
        className="buyzen-hero-blueprint buyzen-corners overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-hero-border)] text-[var(--color-hero-ink)]"
      >
        <div className="grid lg:grid-cols-12">
          {/* Left Editorial Column (7 cols) */}
          <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-7 lg:border-r lg:border-[var(--color-hero-border)] lg:p-12">
            <div>
              {/* Index Header Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-hero-border)] pb-4">
                <div className="inline-flex items-center gap-2.5">
                  <span className="font-mono-tech rounded-[var(--radius-sm)] bg-[#B8FF2C] px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#0B0F17] uppercase">
                    BZ / {padIndex(slideIdx % slides.length)}
                  </span>
                  <span className="font-mono-tech text-[10.5px] font-semibold tracking-[0.12em] text-[var(--color-hero-ink-muted)] uppercase">
                    {currentSlide.eyebrow}
                  </span>
                </div>
                <span className="font-mono-tech inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--color-hero-accent-text)] uppercase">
                  <span className="buyzen-live-dot" aria-hidden="true" />
                  LIVE · INR (₹)
                </span>
              </div>

              <h1 className="font-display mt-7 text-[2.35rem] font-bold leading-[0.98] tracking-[-0.04em] text-[var(--color-hero-ink)] sm:text-[3.4rem] xl:text-[4rem]">
                {currentSlide.title}
              </h1>

              {currentSlide.subtitle && (
                <p className="mt-5 max-w-xl text-sm leading-relaxed text-[var(--color-hero-ink-muted)] sm:text-[15.5px]">
                  {currentSlide.subtitle}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={currentSlide.ctaTo}>
                  <Button variant="primary" size="lg">
                    {currentSlide.ctaLabel}
                    <ArrowRight className="buyzen-mi-arrow h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
                  </Button>
                </Link>
                <Link
                  to="/deals"
                  className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] px-5 text-sm font-semibold text-[var(--color-hero-ink)] transition-[transform,background-color,border-color,color] duration-200 ease-[var(--ease-standard)] hover:border-[var(--color-border-hover)] hover:bg-[var(--color-btn-secondary-hover)] active:scale-[0.98]"
                >
                  <span className="buyzen-live-dot buyzen-live-dot-amber" aria-hidden="true" />
                  View Live Deals
                </Link>
              </div>

              {slides.length > 1 && (
                <div className="mt-7 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] text-[var(--color-hero-ink)] transition-colors hover:border-[var(--color-brand-primary)] hover:text-[var(--color-hero-accent-text)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono-tech px-2 text-[11px] font-semibold text-[var(--color-hero-ink-muted)]">
                    {padIndex(slideIdx % slides.length)} / {padIndex(slides.length - 1)}
                  </span>
                  <button
                    type="button"
                    aria-label="Next slide"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] text-[var(--color-hero-ink)] transition-colors hover:border-[var(--color-brand-primary)] hover:text-[var(--color-hero-accent-text)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={carouselPaused ? 'Play carousel' : 'Pause carousel'}
                    onClick={() => setCarouselPaused((p) => !p)}
                    className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)] text-[var(--color-hero-ink)] transition-colors hover:border-[var(--color-brand-primary)] hover:text-[var(--color-hero-accent-text)]"
                  >
                    {carouselPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Hardware Telemetry Readout */}
            <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-hero-border)] bg-[var(--color-hero-border)] sm:grid-cols-4">
              {[
                { label: 'ACTIVE SKUS', value: loading ? '—' : String(products.length) },
                { label: 'IN STOCK', value: loading ? '—' : String(inStockCount), lime: true },
                { label: 'DEPARTMENTS', value: loading ? '—' : padIndex(Math.max(0, categories.length - 1)) },
                { label: 'CURRENCY', value: 'INR ₹' },
              ].map((stat) => (
                <div key={stat.label} className="bg-[var(--color-hero-card)] px-3.5 py-3">
                  <dt className="font-mono-tech text-[9.5px] font-semibold tracking-[0.1em] text-[var(--color-hero-ink-subtle)] uppercase">
                    {stat.label}
                  </dt>
                  <dd
                    className={`font-display tabular-nums mt-1 text-lg font-bold leading-none ${
                      stat.lime ? 'text-[var(--color-hero-accent-text)]' : 'text-[var(--color-hero-ink)]'
                    }`}
                  >
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right Asymmetric Hardware Showcase Column (5 cols) */}
          <div className="flex flex-col justify-between bg-[var(--color-hero-panel)] p-5 sm:p-7 lg:col-span-5">
            {currentSlide.imageUrl ? (
              <div className="group relative flex h-full min-h-[320px] flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-hero-border)] bg-[var(--color-hero-card)]">
                <picture className="flex-1">
                  {currentSlide.mobileImageUrl && (
                    <source media="(max-width: 640px)" srcSet={currentSlide.mobileImageUrl} />
                  )}
                  <img
                    src={currentSlide.imageUrl}
                    alt={currentSlide.altText}
                    className="h-full max-h-[420px] w-full object-cover transition-transform duration-300 ease-[var(--ease-standard)] group-hover:scale-[1.03]"
                  />
                </picture>
                <div className="flex items-center justify-between border-t border-[var(--color-hero-border)] bg-[var(--color-hero-card)] px-4 py-3">
                  <span className="font-mono-tech truncate text-[10.5px] text-[var(--color-hero-ink-muted)] uppercase">
                    {currentSlide.altText}
                  </span>
                  <Link
                    to={currentSlide.ctaTo}
                    className="font-mono-tech inline-flex shrink-0 items-center gap-1 text-[10.5px] font-bold text-[var(--color-hero-accent-text)] uppercase hover:underline"
                  >
                    Open
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : heroPrimary ? (
              <div className="flex h-full flex-col gap-3.5">
                {/* Primary Spotlight Hardware Module with Overlapping Callouts & Quick Add */}
                <Link
                  to={`/product/${heroPrimary.slug}`}
                  className="buyzen-mi-card buyzen-corners group relative flex flex-1 flex-col justify-between overflow-hidden rounded-[var(--radius-md)] border bg-[var(--color-hero-card)] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[10px] font-semibold tracking-[0.12em] text-[var(--color-hero-accent-text)] uppercase">
                      FEATURED · {heroPrimary.brands?.name || 'BUYZEN'}
                    </span>
                    <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-hero-border)] bg-[var(--color-hero-panel)] px-2 py-0.5 text-[9.5px] font-bold text-[var(--color-hero-ink)]">
                      <span className="buyzen-live-dot" aria-hidden="true" />
                      STK {heroPrimary.stock_quantity ?? 0}
                    </span>
                  </div>

                  <div className="relative my-3 flex h-48 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[#E8ECF1] p-4 sm:h-52">
                    <img
                      src={getPrimaryImage(heroPrimary)}
                      alt={heroPrimary.name}
                      className="buyzen-mi-card-img max-h-full max-w-full object-contain mix-blend-multiply"
                    />
                    {Number(heroPrimary.mrp) > Number(heroPrimary.selling_price) && (
                      <div className="font-mono-tech pointer-events-none absolute top-2 right-2 rounded-[var(--radius-sm)] bg-[#FF6B2C] px-2 py-0.5 text-[10px] font-bold text-[#111412] uppercase">
                        −
                        {Math.round(
                          ((Number(heroPrimary.mrp) - Number(heroPrimary.selling_price)) /
                            Number(heroPrimary.mrp)) *
                            100,
                        )}
                        %
                      </div>
                    )}
                    {/* Translucent Hover Spec & Quick-Add Strip */}
                    <div className="buyzen-mi-spec-tray absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 border-t border-white/15 bg-[#111412]/90 px-3 py-2 backdrop-blur-md">
                      <span className="font-mono-tech truncate text-[9.5px] text-[#E6EAF0]">
                        {[
                          heroPrimary.sku,
                          heroPrimary.categories?.name,
                          heroPrimary.warranty_info,
                        ]
                          .filter(Boolean)
                          .slice(0, 3)
                          .join(' • ')}
                      </span>
                      <button
                        type="button"
                        disabled={(heroPrimary.stock_quantity ?? 0) <= 0}
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          addToCart(heroPrimary)
                        }}
                        className="inline-flex h-6.5 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] bg-[#C4F82A] px-2.5 text-[10.5px] font-bold text-[#111412] transition-colors hover:bg-[#CEFF3B] disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                        Quick Add
                      </button>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-1 font-display text-base font-bold text-[var(--color-hero-ink)]">
                        {heroPrimary.name}
                      </p>
                      <p className="font-mono-tech mt-0.5 text-[10px] text-[var(--color-hero-ink-subtle)] uppercase">
                        {heroPrimary.categories?.name || 'Electronics'}
                      </p>
                    </div>
                    <p className="font-display tabular-nums shrink-0 text-xl font-bold text-[var(--color-hero-accent-text)]">
                      {formatINR(heroPrimary.selling_price)}
                    </p>
                  </div>
                </Link>

                {/* Secondary Stacked Hardware Pair */}
                {heroSecondary.length > 0 && (
                  <div className="grid grid-cols-2 gap-3.5">
                    {heroSecondary.map((p, idx) => (
                      <Link
                        key={p.id}
                        to={`/product/${p.slug}`}
                        className="buyzen-mi-card group flex flex-col justify-between rounded-[var(--radius-md)] border bg-[var(--color-hero-card)] p-3"
                      >
                        <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[#E8ECF1] p-2">
                          <img
                            src={getPrimaryImage(p)}
                            alt={p.name}
                            className="buyzen-mi-card-img max-h-full max-w-full object-contain mix-blend-multiply"
                          />
                          <div className="buyzen-mi-spec-tray absolute inset-x-0 bottom-0 flex items-center justify-center border-t border-white/15 bg-[#111412]/88 px-2 py-1 backdrop-blur-sm">
                            <button
                              type="button"
                              disabled={(p.stock_quantity ?? 0) <= 0}
                              onClick={(e) => {
                                e.preventDefault()
                                e.stopPropagation()
                                addToCart(p)
                              }}
                              className="inline-flex h-5.5 w-full cursor-pointer items-center justify-center gap-1 rounded-[3px] bg-[#C4F82A] text-[10px] font-bold text-[#111412] hover:bg-[#CEFF3B]"
                            >
                              <Plus className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
                              Quick Add
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5">
                          <p className="font-mono-tech flex items-center justify-between text-[9.5px] tracking-[0.08em] text-[var(--color-hero-ink-subtle)] uppercase">
                            <span className="truncate">{p.brands?.name || 'BUYZEN'}</span>
                            <span>{padIndex(idx + 1)}</span>
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-[var(--color-hero-ink)]">
                            {p.name}
                          </p>
                          <p className="font-mono-tech mt-1 text-xs font-bold text-[var(--color-hero-accent-text)]">
                            {formatINR(p.selling_price)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--color-hero-border)] bg-[var(--color-hero-card)] p-8 text-center">
                <Cpu className="mb-3 h-8 w-8 text-[var(--color-hero-ink-subtle)]" strokeWidth={1.25} />
                <p className="font-mono-tech text-xs text-[var(--color-hero-ink-muted)] uppercase">
                  Awaiting Live Catalogue Items
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {error && <ErrorState title="Storefront catalogue unavailable" description={error} onRetry={loadStorefront} />}

      {/* ====================================================================
          2. HORIZONTAL SNAP-SCROLLING 7-DEPARTMENT CATEGORY STRIP
          ==================================================================== */}
      <section aria-labelledby="cat-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3.5">
          <div>
            <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-brand-primary)] uppercase">
              01 / Departments
            </p>
            <h2 id="cat-heading" className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
              {language === 'hi' ? 'श्रेणी के अनुसार खरीदें' : 'All categories'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 lg:hidden">
              <button
                type="button"
                aria-label="Scroll categories left"
                onClick={() => scrollCategoryStrip(-1)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] text-[var(--color-text-primary)] hover:border-[var(--color-brand-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Scroll categories right"
                onClick={() => scrollCategoryStrip(1)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-solid)] text-[var(--color-text-primary)] hover:border-[var(--color-brand-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <Link
              to="/categories"
              className="font-mono-tech inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-[var(--color-text-secondary)] uppercase transition-colors hover:text-[var(--color-brand-primary)]"
            >
              View Directory
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-[var(--radius-md)]" />
            ))}
          </div>
        ) : (
          <div
            ref={catStripRef}
            className="buyzen-no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-7 lg:overflow-visible lg:pb-0"
          >
            {categories.map((cat, idx) => {
              const Icon = CAT_ICONS[cat.slug] || Cpu
              return (
                <Link
                  key={cat.id}
                  to={`/category/${encodeURIComponent(cat.slug)}`}
                  className="buyzen-titanium-surface buyzen-mi-dept group relative flex w-[164px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[var(--radius-md)] border p-4 lg:w-auto"
                >
                  {/* Top-edge acid-lime highlight bar on hover */}
                  <span
                    aria-hidden="true"
                    className="buyzen-mi-dept-bar absolute inset-x-0 top-0 h-[2.5px] bg-[var(--color-signal-lime)]"
                  />

                  <div className="flex items-start justify-between gap-2">
                    <span className="buyzen-mi-dept-idx font-display text-lg font-bold leading-none text-[var(--color-text-primary)] tabular-nums">
                      {padIndex(idx)}
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform duration-200 ease-[var(--ease-standard)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-text-primary)]"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="my-4">
                    {cat.image_url ? (
                      <img
                        src={cat.image_url}
                        alt=""
                        className="buyzen-mi-dept-icon h-10 w-10 rounded-[var(--radius-sm)] object-cover"
                      />
                    ) : (
                      <Icon
                        className="buyzen-mi-dept-icon h-7 w-7 text-[var(--color-text-primary)]"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <span className="text-[13px] font-semibold leading-tight text-[var(--color-text-primary)]">
                    {language === 'hi' && cat.name_hi ? cat.name_hi : cat.name}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* ====================================================================
          3. ASYMMETRIC EDITORIAL COLLECTIONS (Zero generic blue gradients)
          ==================================================================== */}
      <section aria-label="Curated collections" className="grid gap-4 lg:grid-cols-12">
        <Link
          to="/category/computers"
          className="buyzen-hero-blueprint buyzen-corners group relative flex min-h-[240px] flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-hero-border)] p-7 text-[var(--color-hero-ink)] transition-colors hover:border-[var(--color-brand-soft-border)] lg:col-span-6"
        >
          <div>
            <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-hero-accent-text)] uppercase">
              COL / 01 · WORK &amp; CREATE
            </p>
            <h3 className="font-display mt-3 max-w-md text-2xl font-bold leading-tight sm:text-3xl">
              OLED Laptops, Motherboards &amp; 4K Displays
            </h3>
            <p className="mt-2 max-w-sm text-sm text-[var(--color-hero-ink-muted)]">
              Color-accurate ProArt monitors, workstation laptops, and precision peripherals for creators and engineers.
            </p>
          </div>
          <span className="font-mono-tech mt-6 inline-flex items-center gap-2 text-xs font-bold text-[var(--color-hero-accent-text)] uppercase">
            Explore Department
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
        </Link>

        <Link
          to="/category/mobiles"
          className="buyzen-titanium-surface group relative flex min-h-[240px] flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] p-6 transition-colors hover:border-[var(--color-brand-soft-border)] lg:col-span-3"
        >
          <div>
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase">
              COL / 02 · MOBILITY
            </p>
            <h3 className="font-display mt-3 text-xl font-bold leading-snug text-[var(--color-text-primary)]">
              Flagship 5G Phones &amp; Smartwatches
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Verified Indian warranty handsets, tablets, and daily wearables.
            </p>
          </div>
          <span className="font-mono-tech mt-6 inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-brand-primary)] uppercase">
            Shop Mobile
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </Link>

        <Link
          to="/category/gaming"
          className="group relative flex min-h-[240px] flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-gaming-border)] bg-[var(--color-gaming-bg)] p-6 text-[var(--color-hero-ink)] transition-colors hover:border-[#FF6B2C] lg:col-span-3"
        >
          <div>
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.14em] text-[var(--color-hero-amber-text)] uppercase">
              COL / 03 · PLAY &amp; AUDIO
            </p>
            <h3 className="font-display mt-3 text-xl font-bold leading-snug text-[var(--color-hero-ink)]">
              Gaming Rigs, Peripherals &amp; ANC Audio
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-hero-ink-muted)]">
              Low-latency Logitech mice, controllers, Wi-Fi 6 routers &amp; wireless audio.
            </p>
          </div>
          <span className="font-mono-tech mt-6 inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-hero-amber-text)] uppercase">
            Shop Gaming
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </Link>
      </section>

      {/* ====================================================================
          4. ACTIVE DEALS & COUPONS LEDGER (Hyper-Amber Signal)
          ==================================================================== */}
      {(coupons.length > 0 || discountedProducts.length > 0) && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3.5">
            <div>
              <p className="font-mono-tech inline-flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-signal-amber)] uppercase">
                <span className="buyzen-live-dot buyzen-live-dot-amber" aria-hidden="true" />
                02 / Live Markdowns &amp; Coupons
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
                Active Deals &amp; Offers
              </h2>
            </div>
            <Link
              to="/deals"
              className="font-mono-tech inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-[var(--color-signal-amber)] uppercase hover:underline"
            >
              All Deals
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {coupons.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-dashed border-[var(--color-signal-amber)]/50 bg-[var(--color-surface-solid)] px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5 text-[var(--color-signal-amber)]" strokeWidth={1.75} />
                      <span className="font-mono-tech text-sm font-bold tracking-[0.04em] text-[var(--color-text-primary)]">
                        {c.code}
                      </span>
                    </div>
                    <p className="font-mono-tech mt-1 truncate text-[10.5px] text-[var(--color-text-secondary)]">
                      {c.discount_type === 'percentage'
                        ? `${c.discount_value}% OFF`
                        : `${formatINR(c.discount_value)} OFF`}
                      {c.min_cart_amount > 0 ? ` · MIN ${formatINR(c.min_cart_amount)}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(c.code)}
                    aria-label={`Copy coupon code ${c.code}`}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] px-2.5 text-[10px] font-semibold text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-signal-amber)] hover:text-[var(--color-signal-amber)]"
                  >
                    {copiedCode === c.code ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span className="font-mono-tech uppercase">{copiedCode === c.code ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {discountedProducts.length > 0 && (
            <div className="buyzen-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {discountedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
          5. NEW ARRIVALS
          ==================================================================== */}
      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3.5">
          <div>
            <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-brand-primary)] uppercase">
              03 / Latest Releases · {products.length} SKUs
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
              {language === 'hi' ? 'नए उत्पाद' : 'New Arrivals'}
            </h2>
          </div>
          <Link
            to="/shop"
            className="font-mono-tech inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-[var(--color-text-secondary)] uppercase hover:text-[var(--color-brand-primary)]"
          >
            Browse All
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-[360px] w-full rounded-[var(--radius-lg)]" />
            ))}
          </div>
        ) : newArrivals.length === 0 ? (
          <EmptyState
            title="No active products visible yet"
            description="Ensure active products exist in Admin Panel and phase2_customer_migration.sql has been executed in Supabase."
          />
        ) : (
          <div className="buyzen-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* ====================================================================
          6. MORE ELECTRONICS TO EXPLORE
          ==================================================================== */}
      {!loading && products.length > 8 && (
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3.5">
            <div>
              <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase">
                04 / Extended Catalogue
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
                {language === 'hi' ? 'लोकप्रिय इलेक्ट्रॉनिक्स' : 'More Electronics to Explore'}
              </h2>
            </div>
            <Link
              to="/shop"
              className="font-mono-tech inline-flex items-center gap-1 text-[11px] font-semibold tracking-[0.06em] text-[var(--color-text-secondary)] uppercase hover:text-[var(--color-brand-primary)]"
            >
              Full Catalogue
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="buyzen-stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trendingProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* ====================================================================
          7. FEATURED BRANDS LEDGER (TP-Link, Logitech, ASUS, etc.)
          ==================================================================== */}
      {brands.length > 0 && (
        <section>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--color-border)] pb-3.5">
            <div>
              <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase">
                05 / Authorized Manufacturers
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-[26px]">
                Featured Brands
              </h2>
            </div>
            <Badge tone="neutral">{brands.length} Brands</Badge>
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-3 lg:grid-cols-6">
            {brands.map((brand) => (
              <Link
                key={brand.id}
                to={`/brand/${encodeURIComponent(brand.slug)}`}
                className="group flex h-24 flex-col items-center justify-center bg-[var(--color-surface-solid)] p-4 text-center transition-colors hover:bg-[var(--color-brand-soft)]"
              >
                {brand.logo_url ? (
                  <img
                    src={brand.logo_url}
                    alt={brand.name}
                    className="max-h-8 max-w-[110px] object-contain opacity-90 transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <span className="font-display text-lg font-bold tracking-tight text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-primary)]">
                    {brand.name}
                  </span>
                )}
                {brand.logo_url && (
                  <span className="font-mono-tech mt-1.5 text-[10px] font-semibold tracking-[0.06em] text-[var(--color-text-muted)] uppercase">
                    {brand.name}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ====================================================================
          8. RECENTLY VIEWED
          ==================================================================== */}
      {recentProducts.length > 0 && (
        <section>
          <div className="mb-5 border-b border-[var(--color-border)] pb-3.5">
            <p className="font-mono-tech text-[10.5px] font-semibold tracking-[0.14em] text-[var(--color-text-muted)] uppercase">
              06 / Session History
            </p>
            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight">Recently Viewed</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* ====================================================================
          9. 4-COLUMN HARDWARE GUARANTEES LEDGER
          ==================================================================== */}
      <section
        aria-label="BUYZEN commitments"
        className="grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-2 lg:grid-cols-4"
      >
        {[
          {
            idx: '01',
            icon: Truck,
            title: 'India-Wide Shipping',
            desc: 'Configured delivery charges & PIN serviceability shown clearly before checkout.',
          },
          {
            idx: '02',
            icon: ShieldCheck,
            title: 'Server-Verified Pricing',
            desc: 'Every price, coupon, GST breakdown & stock count verified in PostgreSQL.',
          },
          {
            idx: '03',
            icon: RotateCcw,
            title: 'Transparent Orders',
            desc: 'Live tracking timeline, downloadable PDF receipts & verified Razorpay refunds.',
          },
          {
            idx: '04',
            icon: PackageCheck,
            title: 'Own Verified Inventory',
            desc: 'Direct multi-brand stock across 7 core consumer electronics departments.',
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.title}
              className="buyzen-titanium-surface flex flex-col justify-between p-6"
            >
              <div className="flex items-center justify-between">
                <Icon className="h-5 w-5 text-[var(--color-brand-primary)]" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-mono-tech text-[10px] font-semibold text-[var(--color-text-muted)]">
                  {item.idx}
                </span>
              </div>
              <div className="mt-5">
                <h3 className="font-display text-sm font-bold text-[var(--color-text-primary)]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {item.desc}
                </p>
              </div>
            </div>
          )
        })}
      </section>
    </div>
  )
}
