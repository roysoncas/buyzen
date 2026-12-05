import { GitCompareArrows, Heart, ShoppingCart, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { formatINR } from '../../lib/formatters'
import { getPrimaryImage, useStore } from './StoreContext'

export function ProductCard({ product }) {
  const { addToCart, wishlistIds, toggleWishlist, compareIds, toggleCompare } = useStore()
  const imgUrl = getPrimaryImage(product)
  const isWishlisted = wishlistIds.includes(product.id)
  const isCompared = compareIds.includes(product.id)
  const outOfStock = (product.stock_quantity ?? 0) <= 0
  const lowStock = !outOfStock && product.stock_quantity <= (product.low_stock_threshold ?? 5)
  const hasRealDiscount = Number(product.mrp) > Number(product.selling_price)
  const discountPct = hasRealDiscount
    ? Math.round(((Number(product.mrp) - Number(product.selling_price)) / Number(product.mrp)) * 100)
    : 0
  const reviewSummary = product.reviewSummary

  return (
    <Card hover className="group flex h-full flex-col overflow-hidden p-3.5">
      {/* Studio Image Stage */}
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-white p-4">
        <Link to={`/product/${product.slug}`} className="flex h-full w-full items-center justify-center">
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={product.name}
              loading="lazy"
              className="max-h-full max-w-full object-contain transition-transform duration-500 ease-[var(--ease-standard)] group-hover:scale-105"
            />
          ) : (
            <span className="text-xs font-semibold text-slate-400">No Image</span>
          )}
        </Link>

        {/* Genuine Discount Badge (Only when MRP > Selling Price) */}
        {hasRealDiscount && discountPct > 0 && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-gradient-to-r from-[#2563eb] to-[#0ea5e9] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
            -{discountPct}%
          </span>
        )}

        {/* Quick Wishlist & Compare Controls */}
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
            aria-pressed={isWishlisted}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-all duration-200 active:scale-90 ${
              isWishlisted
                ? 'border-rose-200 bg-rose-50 text-rose-600'
                : 'border-slate-200/80 bg-white/90 text-slate-500 hover:border-rose-200 hover:text-rose-500'
            }`}
          >
            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => toggleCompare(product.id)}
            aria-label={isCompared ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
            aria-pressed={isCompared}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-all duration-200 active:scale-90 ${
              isCompared
                ? 'border-blue-200 bg-blue-50 text-blue-600'
                : 'border-slate-200/80 bg-white/90 text-slate-500 hover:border-blue-200 hover:text-blue-600'
            }`}
          >
            <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Product Info */}
      <div className="mt-3.5 flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          {product.brands?.slug ? (
            <Link
              to={`/brand/${product.brands.slug}`}
              className="truncate text-[11px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase hover:underline"
            >
              {product.brands.name}
            </Link>
          ) : (
            <span className="truncate text-[11px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase">
              {product.brands?.name || 'BUYZEN'}
            </span>
          )}
          {outOfStock ? (
            <Badge tone="danger">Out of stock</Badge>
          ) : lowStock ? (
            <Badge tone="warning">Only {product.stock_quantity} left</Badge>
          ) : (
            <Badge tone="success">In stock</Badge>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="mt-1.5 line-clamp-2 min-h-[2.6rem] text-[14.5px] font-bold leading-snug text-[var(--color-text-primary)] transition-colors hover:text-[var(--color-brand-primary)]"
        >
          {product.name}
        </Link>

        {/* Genuine Customer Rating (ONLY shown when real approved reviews exist) */}
        {reviewSummary && reviewSummary.count > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-bold text-amber-600 dark:text-amber-400">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              {reviewSummary.average}
            </span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              ({reviewSummary.count} {reviewSummary.count === 1 ? 'review' : 'reviews'})
            </span>
          </div>
        )}

        {/* Price Block */}
        <div className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className="tabular-nums text-lg font-extrabold text-[var(--color-text-primary)]">
            {formatINR(product.selling_price)}
          </span>
          {hasRealDiscount && (
            <span className="tabular-nums text-xs text-[var(--color-text-muted)] line-through">
              {formatINR(product.mrp)}
            </span>
          )}
        </div>

        <div className="mt-auto pt-3.5">
          <Button
            variant={outOfStock ? 'secondary' : 'dark'}
            size="md"
            disabled={outOfStock}
            onClick={() => addToCart(product)}
            className="w-full"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            {outOfStock ? 'Out of Stock' : 'Add to Cart'}
          </Button>
        </div>
      </div>
    </Card>
  )
}
