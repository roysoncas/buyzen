import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  GitCompareArrows,
  Heart,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { Field, Input, Select, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatINR } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'
import { useStore } from './StoreContext'

export function ProductDetailPage() {
  const { slug } = useParams()
  const { user } = useAuth()
  const toast = useToast()
  const { addToCart, wishlistIds, toggleWishlist, compareIds, toggleCompare, recordRecentlyViewed } =
    useStore()

  const [product, setProduct] = useState(null)
  const [variants, setVariants] = useState([])
  const [selectedVariant, setSelectedVariant] = useState(null)
  const [activeImgIdx, setActiveImgIdx] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [reviews, setReviews] = useState([])
  const [related, setRelated] = useState([])
  const [taxInfo, setTaxInfo] = useState({ business: null, tax: null, shipping: null })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  // Review form (supports create & edit own review)
  const [rating, setRating] = useState('5')
  const [reviewTitle, setReviewTitle] = useState('')
  const [reviewComment, setReviewComment] = useState('')
  const [editingOwnReview, setEditingOwnReview] = useState(false)
  const [submittingReview, setSubmittingReview] = useState(false)

  const loadProduct = useCallback(async () => {
    if (!supabase || !slug) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('products')
        .select(
          '*, brands(id, name, slug), categories(id, name, slug), product_images(id, public_url, alt_text, is_primary, display_order, variant_id)',
        )
        .eq('slug', slug)
        .eq('status', 'active')
        .is('archived_at', null)
        .maybeSingle()

      if (err) throw err
      if (!data) {
        setProduct(null)
        setLoading(false)
        return
      }

      setProduct(data)
      recordRecentlyViewed(data.id)
      setActiveImgIdx(0)

      const [varRes, revRes, relRes, bizRes, shipRes, taxRes] = await Promise.all([
        supabase
          .from('product_variants')
          .select('*, product_variant_options(attribute_values(value, attribute_definitions(name)))')
          .eq('product_id', data.id)
          .eq('is_active', true)
          .is('archived_at', null)
          .order('created_at'),
        supabase
          .from('product_reviews')
          .select('id, rating, title, comment, created_at, user_id')
          .eq('product_id', data.id)
          .eq('is_approved', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select(PRODUCT_CARD_SELECT)
          .eq('category_id', data.category_id)
          .neq('id', data.id)
          .eq('status', 'active')
          .is('archived_at', null)
          .limit(4),
        supabase
          .from('business_settings')
          .select('is_gst_registered, tax_pricing_mode, state_code')
          .eq('id', true)
          .maybeSingle(),
        supabase
          .from('shipping_settings')
          .select('shipping_mode, flat_rate_inr, free_shipping_threshold_inr, is_active')
          .eq('id', true)
          .maybeSingle(),
        data.tax_category_id
          ? supabase
              .from('tax_categories')
              .select('name, hsn_sac_code, cgst_rate, sgst_rate, igst_rate')
              .eq('id', data.tax_category_id)
              .eq('is_active', true)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ])

      const activeVars = varRes.data || []
      setVariants(activeVars)
      // Prefer first in-stock variant if available
      const firstInStock = activeVars.find((v) => (v.stock_quantity ?? 0) > 0) || activeVars[0] || null
      setSelectedVariant(firstInStock)
      setReviews(revRes.error ? [] : revRes.data || [])
      setRelated(await attachReviewSummaries(relRes.data || []))
      setTaxInfo({
        business: bizRes.error ? null : bizRes.data,
        shipping: shipRes.error ? null : shipRes.data,
        tax: taxRes.error ? null : taxRes.data,
      })
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load product details.'))
    } finally {
      setLoading(false)
    }
  }, [slug, recordRecentlyViewed])

  useEffect(() => {
    void loadProduct()
  }, [loadProduct])

  const images = useMemo(() => {
    return [...(product?.product_images || [])].sort(
      (a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || a.display_order - b.display_order,
    )
  }, [product])

  // Switch active image when a variant has a dedicated image
  const handleSelectVariant = (variant) => {
    setSelectedVariant(variant)
    if (variant?.id && images.length > 0) {
      const matchIdx = images.findIndex((img) => img.variant_id === variant.id)
      if (matchIdx >= 0) setActiveImgIdx(matchIdx)
    }
  }

  // Keyboard gallery navigation (ArrowLeft / ArrowRight / Escape)
  useEffect(() => {
    if (images.length <= 1 && !zoomOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape' && zoomOpen) {
        setZoomOpen(false)
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveImgIdx((prev) => (prev + 1) % images.length)
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [images.length, zoomOpen])

  const myReview = useMemo(
    () => (user ? reviews.find((r) => r.user_id === user.id) || null : null),
    [reviews, user],
  )

  const startEditReview = () => {
    if (!myReview) return
    setRating(String(myReview.rating))
    setReviewTitle(myReview.title || '')
    setReviewComment(myReview.comment || '')
    setEditingOwnReview(true)
  }

  const handleSubmitReview = async (e) => {
    e.preventDefault()
    if (!user || !product) return
    if (reviewComment.trim().length < 3) {
      toast.error('Please write a short review comment (at least 3 characters).')
      return
    }
    setSubmittingReview(true)
    try {
      const { error: err } = await supabase.from('product_reviews').upsert(
        {
          product_id: product.id,
          user_id: user.id,
          rating: Number(rating),
          title: reviewTitle.trim() || null,
          comment: reviewComment.trim(),
        },
        { onConflict: 'product_id,user_id' },
      )
      if (err) throw err
      toast.success(myReview ? 'Your review was updated.' : 'Review submitted!')
      setReviewTitle('')
      setReviewComment('')
      setEditingOwnReview(false)
      await loadProduct()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not submit review.'))
    } finally {
      setSubmittingReview(false)
    }
  }

  const handleDeleteOwnReview = async (reviewId) => {
    if (!user) return
    const { error: err } = await supabase
      .from('product_reviews')
      .delete()
      .eq('id', reviewId)
      .eq('user_id', user.id)
    if (err) {
      toast.error(formatSupabaseError(err, 'Could not delete review.'))
    } else {
      toast.info('Review deleted.')
      setEditingOwnReview(false)
      await loadProduct()
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <Skeleton className="aspect-square lg:col-span-6" />
          <Skeleton className="h-96 lg:col-span-6" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
        <ErrorState description={error} onRetry={loadProduct} />
      </div>
    )
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-[var(--container-max)] px-4 py-12 sm:px-6">
        <EmptyState
          title="Product not found"
          description="This product may have been archived or moved."
          action={
            <Link to="/shop">
              <Button variant="primary" size="sm">Back to Shop</Button>
            </Link>
          }
        />
      </div>
    )
  }

  const activeImg = images[activeImgIdx]?.public_url || ''
  const effectivePrice = selectedVariant?.selling_price_override ?? product.selling_price
  const effectiveMrp = selectedVariant?.mrp_override ?? product.mrp
  const effectiveStock = selectedVariant ? selectedVariant.stock_quantity : product.stock_quantity
  const outOfStock = (effectiveStock ?? 0) <= 0
  const hasDiscount = Number(effectiveMrp) > Number(effectivePrice)
  const savings = hasDiscount ? Number(effectiveMrp) - Number(effectivePrice) : 0
  const isWishlisted = wishlistIds.includes(product.id)
  const isCompared = compareIds.includes(product.id)
  const specEntries = Object.entries(product.specifications || {})
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating), 0) / reviews.length).toFixed(1)
      : null

  // Truthful GST & Shipping summary
  const gstNote = (() => {
    if (taxInfo.business?.is_gst_registered && taxInfo.tax) {
      const modeLabel =
        taxInfo.business.tax_pricing_mode === 'tax_exclusive' ? 'plus' : 'inclusive of'
      return `Price is ${modeLabel} ${taxInfo.tax.igst_rate}% GST (${taxInfo.tax.name}${taxInfo.tax.hsn_sac_code ? `, HSN ${taxInfo.tax.hsn_sac_code}` : ''}).`
    }
    return 'Tax configuration managed by store administrator (₹0 GST while unregistered).'
  })()

  const shippingNote = (() => {
    const s = taxInfo.shipping
    if (!s || !s.is_active || s.shipping_mode === 'unconfigured') {
      return 'India-wide delivery; final shipping verified at checkout'
    }
    if (s.shipping_mode === 'flat_rate') {
      return `Flat India shipping: ${formatINR(s.flat_rate_inr || 0)}`
    }
    return `Free shipping above ${formatINR(s.free_shipping_threshold_inr || 0)} (else ${formatINR(s.flat_rate_inr || 0)})`
  })()

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-12 px-4 py-8 sm:px-6">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/shop" className="hover:text-[var(--color-brand-primary)]">Shop</Link>
        {product.categories && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link
              to={`/category/${encodeURIComponent(product.categories.slug)}`}
              className="hover:text-[var(--color-brand-primary)]"
            >
              {product.categories.name}
            </Link>
          </>
        )}
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">{product.name}</span>
      </nav>

      {/* Main Split Gallery + Purchase Summary */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Image Gallery with Lightbox Zoom & Arrow Controls */}
        <div className="space-y-3 lg:col-span-6">
          <Card spotlight={false} className="buyzen-corners group relative flex aspect-square items-center justify-center bg-[var(--color-studio-bay)] p-8">
            {activeImg ? (
              <>
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Zoom product image"
                  className="flex h-full w-full cursor-zoom-in items-center justify-center"
                >
                  <img
                    src={activeImg}
                    alt={images[activeImgIdx]?.alt_text || product.name}
                    className="max-h-full max-w-full object-contain mix-blend-multiply transition-transform duration-300 ease-[var(--ease-standard)] group-hover:scale-[1.03]"
                  />
                </button>
                <span className="font-mono-tech pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-white/15 bg-[#0b0f17]/90 px-2.5 py-1 text-[10px] font-semibold tracking-[0.06em] text-[#f4f6fa] uppercase">
                  <ZoomIn className="h-3.5 w-3.5 text-[#b8ff2c]" />
                  Zoom
                </span>
              </>
            ) : (
              <span className="font-mono-tech text-xs text-slate-500 uppercase">No product image</span>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length)}
                  className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-black/15 bg-white/90 text-[#0b0f17] transition-colors hover:border-[#0b0f17] hover:bg-[#b8ff2c]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => setActiveImgIdx((prev) => (prev + 1) % images.length)}
                  className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-black/15 bg-white/90 text-[#0b0f17] transition-colors hover:border-[#0b0f17] hover:bg-[#b8ff2c]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </Card>

          {images.length > 1 && (
            <div className="flex flex-wrap gap-2.5">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImgIdx(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`h-18 w-18 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border-2 bg-[var(--color-studio-bay)] p-1.5 transition-colors ${
                    activeImgIdx === idx
                      ? 'border-[var(--color-signal-lime)]'
                      : 'border-[var(--color-border)] opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.public_url}
                    alt={img.alt_text || product.name}
                    className="h-full w-full object-contain mix-blend-multiply"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Panel */}
        <div className="space-y-5 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {product.brands?.slug ? (
                <Link to={`/brand/${product.brands.slug}`}>
                  <Badge tone="brand">{product.brands.name}</Badge>
                </Link>
              ) : (
                <Badge tone="brand">{product.brands?.name || 'BUYZEN'}</Badge>
              )}
              <span className="font-mono text-xs text-[var(--color-text-muted)]">
                SKU: {selectedVariant?.sku || product.sku}
              </span>
              {avgRating && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {avgRating} ({reviews.length})
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {product.name}
            </h1>
            {product.short_description && (
              <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
                {product.short_description}
              </p>
            )}
          </div>

          {/* Pricing Card */}
          <Card className="p-5">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="tabular-nums text-3xl font-extrabold text-[var(--color-text-primary)]">
                {formatINR(effectivePrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="tabular-nums text-base text-[var(--color-text-muted)] line-through">
                    {formatINR(effectiveMrp)}
                  </span>
                  <Badge tone="success">Save {formatINR(savings)}</Badge>
                </>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-[var(--color-text-muted)]">{gstNote}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {outOfStock ? (
                <Badge tone="danger" dot>Currently Out of Stock</Badge>
              ) : (
                <Badge tone="success" dot>In Stock ({effectiveStock} available)</Badge>
              )}
              {product.warranty_info && <Badge tone="neutral">{product.warranty_info}</Badge>}
            </div>

            {/* Variants selector */}
            {variants.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-bold text-[var(--color-text-secondary)] uppercase">
                  Choose Variant
                </p>
                <div className="flex flex-wrap gap-2">
                  {variants.map((v) => {
                    const vOut = (v.stock_quantity ?? 0) <= 0
                    const optionSummary = (v.product_variant_options || [])
                      .map((o) => o.attribute_values?.value)
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={vOut}
                        onClick={() => handleSelectVariant(v)}
                        className={`rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition-all ${
                          vOut
                            ? 'cursor-not-allowed border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)] line-through opacity-60'
                            : selectedVariant?.id === v.id
                              ? 'cursor-pointer border-[var(--color-brand-primary)] bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
                              : 'cursor-pointer border-[var(--color-border)] bg-[var(--color-surface-solid)] hover:border-[var(--color-border-strong)]'
                        }`}
                      >
                        <div>{v.variant_name}</div>
                        {optionSummary && (
                          <div className="text-[10px] font-normal opacity-80">{optionSummary}</div>
                        )}
                        {vOut && <div className="text-[10px] text-rose-500">Out of stock</div>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                variant="primary"
                size="lg"
                disabled={outOfStock}
                onClick={() => addToCart(product, { variant: selectedVariant })}
                className="flex-1"
              >
                <ShoppingCart className="h-4 w-4" />
                {outOfStock ? 'Out of Stock' : 'Add to Cart'}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => toggleWishlist(product.id)}
                aria-pressed={isWishlisted}
              >
                <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-rose-500 text-rose-500' : ''}`} />
                {isWishlisted ? 'Saved' : 'Wishlist'}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => toggleCompare(product.id)}
                aria-pressed={isCompared}
              >
                <GitCompareArrows className="h-4 w-4" />
                {isCompared ? 'Comparing' : 'Compare'}
              </Button>
            </div>

            <div className="mt-5 grid gap-2.5 border-t border-[var(--color-border)] pt-4 text-xs text-[var(--color-text-secondary)] sm:grid-cols-2">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 shrink-0 text-[var(--color-brand-primary)]" />
                <span>{shippingNote}</span>
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-brand-primary)]" />
                <span>Genuine BUYZEN multi-brand inventory</span>
              </div>
            </div>
          </Card>

          {product.description && (
            <Card className="p-5">
              <h2 className="text-sm font-bold">Overview</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--color-text-secondary)]">
                {product.description}
              </p>
            </Card>
          )}
        </div>
      </div>

      {/* Technical Specifications & Genuine Customer Reviews */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-6">
          <h2 className="mb-4 text-lg font-extrabold">Technical Specifications</h2>
          {specEntries.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
              Detailed technical specifications have not been added for this product yet.
            </p>
          ) : (
            <dl className="divide-y divide-[var(--color-border)] text-sm">
              {specEntries.map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-3 py-2.5">
                  <dt className="font-semibold text-[var(--color-text-secondary)]">{k}</dt>
                  <dd className="col-span-2 text-[var(--color-text-primary)]">{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>

        <Card className="p-6 lg:col-span-6">
          <h2 className="mb-4 text-lg font-extrabold">Customer Reviews ({reviews.length})</h2>

          {user ? (
            (!myReview || editingOwnReview) ? (
              <form onSubmit={handleSubmitReview} className="mb-6 space-y-3 rounded-2xl bg-[var(--color-surface-subtle)] p-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Rating" htmlFor="rev-rating">
                    <Select id="rev-rating" value={rating} onChange={(e) => setRating(e.target.value)}>
                      <option value="5">5 — Excellent</option>
                      <option value="4">4 — Good</option>
                      <option value="3">3 — Average</option>
                      <option value="2">2 — Fair</option>
                      <option value="1">1 — Poor</option>
                    </Select>
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="Headline (Optional)" htmlFor="rev-title">
                      <Input
                        id="rev-title"
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        placeholder="Summary of your experience"
                      />
                    </Field>
                  </div>
                </div>
                <Field label="Your Review" htmlFor="rev-comment" required>
                  <Textarea
                    id="rev-comment"
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share honest feedback about this product"
                    required
                  />
                </Field>
                <div className="flex items-center gap-2">
                  <Button type="submit" variant="primary" size="sm" loading={submittingReview}>
                    {myReview ? 'Update Review' : 'Submit Review'}
                  </Button>
                  {editingOwnReview && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingOwnReview(false)}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            ) : (
              <div className="mb-5 flex items-center justify-between rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-4 py-3 text-xs">
                <span>You have reviewed this product.</span>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={startEditReview}>
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteOwnReview(myReview.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    Delete
                  </Button>
                </div>
              </div>
            )
          ) : (
            <p className="mb-4 text-xs text-[var(--color-text-secondary)]">
              <Link to="/login" className="font-semibold text-[var(--color-brand-primary)] hover:underline">
                Sign in
              </Link>{' '}
              to write a genuine review for this product.
            </p>
          )}

          {reviews.length === 0 ? (
            <EmptyState
              title="No reviews yet"
              description="BUYZEN only displays real customer reviews—be the first to review this item."
            />
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {reviews.map((rev) => (
                <li key={rev.id} className="py-3.5 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-amber-500">
                      {Array.from({ length: rev.rating }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                      {user?.id === rev.user_id && (
                        <Badge tone="brand" className="ml-1.5">Your review</Badge>
                      )}
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)]">
                      {formatDate(rev.created_at)}
                    </span>
                  </div>
                  {rev.title && <p className="mt-1 text-sm font-bold">{rev.title}</p>}
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{rev.comment}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section>
          <h2 className="mb-5 text-xl font-extrabold">Similar in {product.categories?.name}</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Lightbox Zoom Modal */}
      {zoomOpen && activeImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed product image"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="relative flex max-h-[90vh] max-w-4xl flex-col items-center rounded-[var(--radius-lg)] border border-white/15 bg-[var(--color-studio-bay)] p-6 shadow-[var(--shadow-drawer)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close zoom modal"
              onClick={() => setZoomOpen(false)}
              className="absolute top-3 right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-black/15 bg-white text-[#0b0f17] hover:bg-[#b8ff2c]"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={activeImg}
              alt={product.name}
              className="max-h-[75vh] max-w-full object-contain mix-blend-multiply"
            />
            {images.length > 1 && (
              <div className="mt-4 flex items-center gap-3">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length)}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <span className="text-xs font-semibold text-slate-600">
                  {activeImgIdx + 1} / {images.length}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setActiveImgIdx((prev) => (prev + 1) % images.length)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
