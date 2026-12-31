import { Cpu, GitCompareArrows, Heart, Plus, ShoppingCart, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatINR } from '../../lib/formatters'
import { getPrimaryImage, useStore } from './StoreContext'

/**
 * Extracts up to 3 authentic spec callouts from a product record for the hover reveal strip.
 * Never invents fake specs — reads real DB specifications, warranty, category, or SKU.
 */
function extractHardwareSpecLine(product) {
  const parts = []
  const raw = product?.specifications

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [, v] of Object.entries(raw)) {
      if (v === null || v === undefined || String(v).trim() === '') continue
      parts.push(String(v).trim().slice(0, 18))
      if (parts.length >= 3) break
    }
  } else if (Array.isArray(raw)) {
    for (const entry of raw) {
      const v = entry?.value || entry?.val
      if (v === undefined || String(v).trim() === '') continue
      parts.push(String(v).trim().slice(0, 18))
      if (parts.length >= 3) break
    }
  }

  if (parts.length < 2 && product?.categories?.name) {
    parts.push(product.categories.name.slice(0, 18))
  }
  if (parts.length < 3 && product?.warranty_info) {
    parts.push(String(product.warranty_info).slice(0, 18))
  }
  if (parts.length < 3 && product?.sku) {
    parts.push(String(product.sku).slice(0, 14))
  }

  return parts.slice(0, 3).join(' • ')
}

export function ProductCard({ product }) {
  const { addToCart, wishlistIds, toggleWishlist, compareIds, toggleCompare } = useStore()
  const imgUrl = getPrimaryImage(product)
  const isWishlisted = wishlistIds.includes(product.id)
  const isCompared = compareIds.includes(product.id)
  const stockQty = Number(product.stock_quantity ?? 0)
  const outOfStock = stockQty <= 0
  const lowStock = !outOfStock && stockQty <= (product.low_stock_threshold ?? 5)
  const hasRealDiscount = Number(product.mrp) > Number(product.selling_price)
  const discountPct = hasRealDiscount
    ? Math.round(((Number(product.mrp) - Number(product.selling_price)) / Number(product.mrp)) * 100)
    : 0
  const reviewSummary = product.reviewSummary
  const specLine = extractHardwareSpecLine(product)

  return (
    <article className="buyzen-titanium-surface buyzen-mi-card group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border">
      {/* Hairline top accent rule on hover */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] origin-left scale-x-0 transition-transform duration-200 ease-[var(--ease-standard)] group-hover:scale-x-100 ${
          hasRealDiscount ? 'bg-[var(--color-signal-amber)]' : 'bg-[var(--color-signal-lime)]'
        }`}
      />

      {/* Machined Studio Image Bay */}
      <div className="relative aspect-[4/3] overflow-hidden border-b border-[var(--color-border)] bg-[var(--color-studio-bay)]">
        <Link
          to={`/product/${product.slug}`}
          className="flex h-full w-full items-center justify-center p-5 focus-visible:outline-offset-[-3px]"
        >
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={product.name}
              loading="lazy"
              className="buyzen-mi-card-img max-h-full max-w-full object-contain mix-blend-multiply"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-500">
              <Cpu className="h-7 w-7 opacity-40" strokeWidth={1.25} aria-hidden="true" />
              <span className="font-mono-tech text-[10px] tracking-[0.08em] uppercase">No Visual</span>
            </div>
          )}
        </Link>

        {/* Top-Left Deal / SKU Stamp */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1">
          {hasRealDiscount && discountPct > 0 ? (
            <span className="font-mono-tech rounded-[var(--radius-sm)] bg-[var(--color-signal-amber)] px-2 py-0.5 text-[10.5px] font-bold tracking-[0.04em] text-[#111412] uppercase">
              −{discountPct}% OFF
            </span>
          ) : product.sku ? (
            <span className="font-mono-tech rounded-[var(--radius-sm)] border border-black/15 bg-white/85 px-1.5 py-0.5 text-[9.5px] font-semibold tracking-[0.05em] text-[#111412] uppercase">
              {String(product.sku).slice(0, 12)}
            </span>
          ) : null}
        </div>

        {/* Top-Right Quick Corner Stock Badge (with pulsing acid-lime dot) */}
        <div className="pointer-events-none absolute top-2.5 right-2.5">
          <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-black/12 bg-white/92 px-2 py-0.5 text-[10px] font-bold tracking-[0.04em] text-[#111412] uppercase">
            <span
              aria-hidden="true"
              className={`buyzen-live-dot ${
                outOfStock
                  ? 'buyzen-live-dot-danger'
                  : lowStock
                    ? 'buyzen-live-dot-amber'
                    : ''
              }`}
            />
            {outOfStock ? 'OUT' : `STK ${stockQty}`}
          </span>
        </div>

        {/* Translucent Hover Spec & Quick-Action Reveal Strip (GPU translate3d) */}
        <div className="buyzen-mi-spec-tray absolute inset-x-0 bottom-0 flex flex-col gap-2 border-t border-white/15 bg-[#111412]/88 px-3 py-2.5 backdrop-blur-md">
          {specLine && (
            <p className="font-mono-tech truncate text-[9.5px] font-medium tracking-[0.03em] text-[#E6EAF0]">
              {specLine}
            </p>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addToCart(product)}
              className={[
                'inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-sm)] text-[11px] font-bold tracking-[-0.01em] transition-[transform,background-color] duration-180 active:scale-[0.98]',
                outOfStock
                  ? 'cursor-not-allowed bg-white/15 text-white/50'
                  : 'bg-[#C4F82A] text-[#111412] hover:bg-[#CEFF3B]',
              ].join(' ')}
            >
              <Plus className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
              {outOfStock ? 'Unavailable' : 'Quick Add'}
            </button>

            <button
              type="button"
              onClick={() => toggleCompare(product.id)}
              aria-label={isCompared ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
              aria-pressed={isCompared}
              className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border transition-colors ${
                isCompared
                  ? 'border-[#C4F82A] bg-[#C4F82A] text-[#111412]'
                  : 'border-white/20 bg-white/10 text-[#F4F6FA] hover:border-[#C4F82A] hover:text-[#C4F82A]'
              }`}
            >
              <GitCompareArrows className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
              aria-pressed={isWishlisted}
              className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border transition-colors ${
                isWishlisted
                  ? 'border-[#FF6B2C] bg-[#FF6B2C] text-[#111412]'
                  : 'border-white/20 bg-white/10 text-[#F4F6FA] hover:border-[#FF6B2C] hover:text-[#FF6B2C]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-current' : ''}`} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Product Data Sheet */}
      <div className="flex flex-1 flex-col p-4">
        {/* Brand + Live Stock Telemetry */}
        <div className="flex items-center justify-between gap-2">
          {product.brands?.slug ? (
            <Link
              to={`/brand/${product.brands.slug}`}
              className="font-mono-tech truncate text-[10.5px] font-semibold tracking-[0.1em] text-[var(--color-text-secondary)] uppercase transition-colors hover:text-[var(--color-text-primary)]"
            >
              {product.brands.name}
            </Link>
          ) : (
            <span className="font-mono-tech truncate text-[10.5px] font-semibold tracking-[0.1em] text-[var(--color-text-secondary)] uppercase">
              {product.brands?.name || 'BUYZEN'}
            </span>
          )}

          <span className="font-mono-tech inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold tracking-[0.04em] uppercase">
            {outOfStock ? (
              <span className="text-[var(--color-danger)]">Out of stock</span>
            ) : lowStock ? (
              <span className="text-[var(--color-warning)]">Low · {stockQty}</span>
            ) : (
              <span className="text-[var(--color-success)]">In stock</span>
            )}
          </span>
        </div>

        {/* Title */}
        <Link
          to={`/product/${product.slug}`}
          className="mt-2 line-clamp-2 min-h-[2.55rem] text-[14px] font-semibold leading-snug tracking-[-0.01em] text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-brand-primary)]"
        >
          {product.name}
        </Link>

        {/* Approved Customer Rating */}
        {reviewSummary && reviewSummary.count > 0 && (
          <div className="font-mono-tech mt-2 flex items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--color-warning-bg)] px-1.5 py-0.5 font-bold text-[var(--color-warning)]">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              {reviewSummary.average}
            </span>
            <span className="text-[var(--color-text-muted)]">({reviewSummary.count})</span>
          </div>
        )}

        {/* Pricing + CTA Footer */}
        <div className="mt-auto pt-3.5">
          <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display tabular-nums text-[19px] font-bold leading-none tracking-tight text-[var(--color-text-primary)]">
                  {formatINR(product.selling_price)}
                </span>
                {hasRealDiscount && (
                  <span className="font-mono-tech text-[11px] text-[var(--color-text-muted)] line-through">
                    {formatINR(product.mrp)}
                  </span>
                )}
              </div>
              {hasRealDiscount && (
                <span className="font-mono-tech text-[10px] font-semibold text-[var(--color-signal-amber)] uppercase">
                  Save {formatINR(Number(product.mrp) - Number(product.selling_price))}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => addToCart(product)}
              className={[
                'inline-flex min-h-9.5 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] border text-xs font-bold tracking-[0.01em]',
                'transition-[transform,background-color,border-color,color] duration-200 ease-[var(--ease-standard)] active:scale-[0.98]',
                outOfStock
                  ? 'cursor-not-allowed border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-text-muted)]'
                  : 'border-[var(--color-border-strong)] bg-[var(--color-surface-inset)] text-[var(--color-text-primary)] hover:border-[#111412] hover:bg-[#111412] hover:text-[#C4F82A]',
              ].join(' ')}
            >
              <ShoppingCart className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              {outOfStock ? 'Out of Stock' : 'Add to Cart'}
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
