import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Heart,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/FeedbackStates'
import { formatINR } from '../../lib/formatters'
import { useAuth } from '../auth/AuthContext'
import { previewCustomerCheckout } from './services/accountService'
import { getPrimaryImage, useStore } from './StoreContext'

export function CartPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const {
    cartItems,
    cartCount,
    cartSubtotal,
    updateCartQuantity,
    removeFromCart,
    wishlistIds,
    toggleWishlist,
  } = useStore()

  const [serverPreview, setServerPreview] = useState(null)

  useEffect(() => {
    if (!user || cartItems.length === 0) {
      setServerPreview(null)
      return
    }
    let active = true
    previewCustomerCheckout()
      .then((res) => {
        if (active) setServerPreview(res)
      })
      .catch(() => {
        if (active) setServerPreview(null)
      })
    return () => {
      active = false
    }
  }, [user, cartItems])

  const hasUnavailable = cartItems.some((item) => {
    const prod = item.products || {}
    const avail = item.product_variants?.stock_quantity ?? prod.stock_quantity ?? 0
    return prod.status === 'inactive' || prod.archived_at || avail <= 0 || item.quantity > avail
  })

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Shopping Cart ({cartCount})
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Review items, adjust quantities, or save items to your wishlist before checkout.
          </p>
        </div>
        <Link to="/shop" className="text-sm font-semibold text-[var(--color-brand-primary)] hover:underline">
          Continue Shopping
        </Link>
      </div>

      {cartItems.length === 0 ? (
        <EmptyState
          title="Your shopping cart is empty"
          description="Browse smartphones, laptops, gaming gear, and audio accessories to fill your cart."
          action={
            <Link to="/shop">
              <Button variant="primary" size="md">
                <ShoppingCart className="h-4 w-4" />
                Browse Shop
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {cartItems.map((item) => {
              const product = item.products || {}
              const variant = item.product_variants
              const unitPrice = Number(variant?.selling_price_override ?? product.selling_price ?? 0)
              const unitMrp = Number(variant?.mrp_override ?? product.mrp ?? 0)
              const avail = variant ? variant.stock_quantity : product.stock_quantity
              const thumb = getPrimaryImage(product)
              const unavailable =
                product.status === 'inactive' ||
                Boolean(product.archived_at) ||
                (avail ?? 0) <= 0
              const exceedsStock = !unavailable && item.quantity > (avail ?? 0)
              const isSaved = wishlistIds.includes(product.id)

              return (
                <Card key={item.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  <Link
                    to={`/product/${product.slug}`}
                    className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-studio-bay)] p-2"
                  >
                    {thumb ? (
                      <img src={thumb} alt={product.name} className="max-h-full max-w-full object-contain mix-blend-multiply" />
                    ) : (
                      <span className="font-mono-tech text-[10px] text-slate-500">NO IMG</span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase">
                        {product.brands?.name || 'BUYZEN'}
                      </span>
                      {unavailable && <Badge tone="danger">Unavailable</Badge>}
                      {exceedsStock && (
                        <Badge tone="warning">Only {avail} left in stock</Badge>
                      )}
                    </div>

                    <Link
                      to={`/product/${product.slug}`}
                      className="mt-0.5 block text-base font-bold text-[var(--color-text-primary)] hover:text-[var(--color-brand-primary)]"
                    >
                      {product.name}
                    </Link>

                    {variant?.variant_name && (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Variant: {variant.variant_name}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-baseline gap-2">
                      <span className="tabular-nums text-base font-extrabold">
                        {formatINR(unitPrice)}
                      </span>
                      {unitMrp > unitPrice && (
                        <span className="tabular-nums text-xs text-[var(--color-text-muted)] line-through">
                          {formatINR(unitMrp)}
                        </span>
                      )}
                      <span className="text-xs text-[var(--color-text-muted)]">
                        · Line total: <strong>{formatINR(unitPrice * item.quantity)}</strong>
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-solid)]">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() => updateCartQuantity(item, item.quantity - 1)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center hover:bg-[var(--color-surface-subtle)]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="tabular-nums px-3 text-xs font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={unavailable || item.quantity >= (avail ?? 50)}
                          onClick={() => updateCartQuantity(item, item.quantity + 1)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (!isSaved) toggleWishlist(product.id)
                          removeFromCart(item)
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-brand-primary)]"
                      >
                        <Heart className="h-3.5 w-3.5" />
                        Move to Wishlist
                      </button>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-500 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>

          <div className="lg:col-span-4">
            <Card className="sticky top-24 space-y-4 p-5">
              <h2 className="text-base font-extrabold">Order Summary</h2>

              {hasUnavailable && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    One or more items exceed available stock or are unavailable. Adjust quantities or
                    remove them before checkout.
                  </span>
                </div>
              )}

              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--color-text-secondary)]">Subtotal ({cartCount} items)</dt>
                  <dd className="tabular-nums font-bold">
                    {formatINR(serverPreview?.subtotal ?? cartSubtotal)}
                  </dd>
                </div>
                {serverPreview && (
                  <>
                    <div className="flex justify-between">
                      <dt className="text-[var(--color-text-secondary)]">Estimated Shipping</dt>
                      <dd className="tabular-nums font-bold">
                        {serverPreview.shipping_charge > 0
                          ? formatINR(serverPreview.shipping_charge)
                          : '₹0'}
                      </dd>
                    </div>
                    {serverPreview.is_gst_registered && serverPreview.tax_total > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-[var(--color-text-secondary)]">Estimated GST</dt>
                        <dd className="tabular-nums font-bold">
                          {formatINR(serverPreview.tax_total)}
                        </dd>
                      </div>
                    )}
                  </>
                )}
                <div className="flex justify-between border-t border-[var(--color-border)] pt-3 text-base">
                  <dt className="font-extrabold">Estimated Total</dt>
                  <dd className="tabular-nums font-extrabold text-[var(--color-brand-primary)]">
                    {formatINR(serverPreview?.grand_total ?? cartSubtotal)}
                  </dd>
                </div>
              </dl>

              <p className="text-[11px] text-[var(--color-text-muted)]">
                Apply coupons and confirm shipping address at checkout. All totals are re-verified on
                the server before order creation.
              </p>

              <Button
                variant="primary"
                size="lg"
                disabled={hasUnavailable}
                onClick={() => navigate('/checkout')}
                className="w-full"
              >
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
