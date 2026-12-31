import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Sparkles, Tag } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/FeedbackStates'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatINR } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { ProductCard } from './ProductCard'
import { attachReviewSummaries, PRODUCT_CARD_SELECT } from './services/catalogService'

export function DealsPage() {
  const toast = useToast()
  const [coupons, setCoupons] = useState([])
  const [deals, setDeals] = useState([])
  const [copiedCode, setCopiedCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadDeals = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [coupRes, prodRes] = await Promise.all([
        supabase
          .from('coupons')
          .select('id, code, description, discount_type, discount_value, min_cart_amount, max_discount_amount, starts_at, ends_at')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('products')
          .select(PRODUCT_CARD_SELECT)
          .eq('status', 'active')
          .is('archived_at', null),
      ])

      if (prodRes.error) throw prodRes.error
      const now = Date.now()
      const validCoupons = (coupRes.error ? [] : coupRes.data || []).filter((c) => {
        if (c.starts_at && new Date(c.starts_at).getTime() > now) return false
        if (c.ends_at && new Date(c.ends_at).getTime() < now) return false
        return true
      })

      const discounted = (prodRes.data || [])
        .filter((p) => Number(p.mrp) > Number(p.selling_price))
        .sort((a, b) => {
          const pctA = (Number(a.mrp) - Number(a.selling_price)) / Number(a.mrp)
          const pctB = (Number(b.mrp) - Number(b.selling_price)) / Number(b.mrp)
          return pctB - pctA
        })

      setCoupons(validCoupons)
      setDeals(await attachReviewSummaries(discounted))
    } catch (err) {
      setError(formatSupabaseError(err, 'Could not load current offers.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDeals()
  }, [loadDeals])

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      toast.success(`Copied coupon code ${code}! Apply it at checkout.`)
      window.setTimeout(() => setCopiedCode(''), 2500)
    } catch {
      toast.info(`Use code ${code} at checkout.`)
    }
  }

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-10 px-4 py-8 sm:px-6">
      <div className="buyzen-hero-blueprint buyzen-corners rounded-[var(--radius-lg)] border border-[var(--color-hero-border)] p-7 text-[var(--color-hero-ink)] sm:p-10">
        <div className="font-mono-tech inline-flex items-center gap-2 rounded-[var(--radius-sm)] bg-[#FF6B2C] px-2.5 py-1 text-[10.5px] font-bold tracking-[0.08em] text-[#0B0F17] uppercase">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Verified Deals &amp; Store Coupons
        </div>
        <h1 className="font-display mt-4 text-3xl font-bold tracking-tight text-[var(--color-hero-ink)] sm:text-4xl">
          Current Offers on BUYZEN
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--color-hero-ink-muted)]">
          Every discount shown here is calculated strictly from real database MRP vs. Selling Price,
          and every coupon is validated server-side at checkout.
        </p>
      </div>

      {error && <ErrorState description={error} onRetry={loadDeals} />}

      {/* Active Coupons */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold tracking-tight">Active Coupon Codes</h2>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}
          </div>
        ) : coupons.length === 0 ? (
          <Card className="p-6 text-sm text-[var(--color-text-secondary)]">
            No active store coupon codes are scheduled right now. Active coupons created by the
            store admin will appear here automatically.
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {coupons.map((c) => (
              <Card key={c.id} className="flex flex-col justify-between border-dashed border-[var(--color-signal-amber)]/55 p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech inline-flex items-center gap-1.5 text-base font-bold text-[var(--color-text-primary)]">
                      <Tag className="h-4 w-4 text-[var(--color-signal-amber)]" />
                      {c.code}
                    </span>
                    <Badge tone="amber">
                      {c.discount_type === 'percentage'
                        ? `${c.discount_value}% OFF`
                        : `${formatINR(c.discount_value)} OFF`}
                    </Badge>
                  </div>
                  {c.description && (
                    <p className="mt-2 text-xs text-[var(--color-text-secondary)]">{c.description}</p>
                  )}
                  <div className="mt-3 space-y-0.5 text-[11px] text-[var(--color-text-muted)]">
                    {Number(c.min_cart_amount) > 0 && (
                      <p>Minimum order: {formatINR(c.min_cart_amount)}</p>
                    )}
                    {c.max_discount_amount && (
                      <p>Max discount: {formatINR(c.max_discount_amount)}</p>
                    )}
                    {c.ends_at && <p>Valid until: {formatDate(c.ends_at)}</p>}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4 w-full"
                  onClick={() => copyCode(c.code)}
                >
                  {copiedCode === c.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCode === c.code ? 'Copied!' : 'Copy Code'}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Discounted Products */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold tracking-tight">
          Discounted Electronics ({deals.length})
        </h2>
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-84 w-full" />)}
          </div>
        ) : deals.length === 0 ? (
          <EmptyState
            title="No discounted products right now"
            description="Products priced below MRP will automatically appear in this section."
          />
        ) : (
          <div className="buyzen-stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {deals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
