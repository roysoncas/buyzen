import { useEffect, useState } from 'react'
import { ChevronRight, FileText, RotateCcw, ShieldCheck, Truck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Card } from '../../components/ui/Card'
import { formatINR } from '../../lib/formatters'
import { supabase } from '../../lib/supabaseClient'

const POLICY_CONFIG = {
  privacy: {
    title: 'Privacy Policy',
    icon: ShieldCheck,
    intro:
      'How BUYZEN collects, uses, and protects your account, address, and order records in Supabase PostgreSQL.',
  },
  terms: {
    title: 'Terms & Conditions',
    icon: FileText,
    intro:
      'Terms governing catalogue browsing, order placement, pricing verification, and customer accounts on BUYZEN.',
  },
  returns: {
    title: 'Return & Refund Policy',
    icon: RotateCcw,
    intro:
      'Eligibility and request steps for cancelling eligible orders or submitting a return request after delivery.',
  },
  shipping: {
    title: 'Shipping Information',
    icon: Truck,
    intro:
      'Current India-wide shipping configuration directly from BUYZEN store settings.',
  },
}

export function PolicyPage() {
  const { type } = useParams()
  const key = POLICY_CONFIG[type] ? type : 'privacy'
  const meta = POLICY_CONFIG[key]
  const Icon = meta.icon

  const [business, setBusiness] = useState(null)
  const [shipping, setShipping] = useState(null)

  useEffect(() => {
    if (!supabase) return
    Promise.all([
      supabase.from('business_settings').select('*').eq('id', true).maybeSingle(),
      supabase.from('shipping_settings').select('*').eq('id', true).maybeSingle(),
    ])
      .then(([b, s]) => {
        if (!b.error) setBusiness(b.data)
        if (!s.error) setShipping(s.data)
      })
      .catch(() => {})
  }, [])

  const storeName = business?.store_name || 'BUYZEN'
  const contactEmail = business?.support_email || '[Admin input required in Settings -> Business Settings]'
  const contactPhone = business?.support_phone || '[Admin input required in Settings -> Business Settings]'

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
        <Link to="/" className="hover:text-[var(--color-brand-primary)]">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/support" className="hover:text-[var(--color-brand-primary)]">Support</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="font-semibold text-[var(--color-text-primary)]">{meta.title}</span>
      </nav>

      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{meta.title}</h1>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{meta.intro}</p>
        </div>
      </div>

      <Card className="space-y-5 p-6 text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {key === 'privacy' && (
          <>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">1. Data We Store</h2>
              <p className="mt-1">
                {storeName} stores only the information required to run your shopping account: email
                address, profile name, phone number, saved Indian delivery addresses, cart items,
                wishlist items, product reviews, and order records. All customer tables are protected
                by PostgreSQL Row Level Security (RLS) so each customer can access only their own records.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">2. Payment Data</h2>
              <p className="mt-1">
                {storeName} does not collect or store card numbers, CVV codes, or UPI PINs in this
                phase. Orders are placed with payment status tracked transparently as unpaid until
                an authorized payment workflow is configured.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">3. Contact for Privacy Requests</h2>
              <p className="mt-1">
                Email: <strong className="text-[var(--color-text-primary)]">{contactEmail}</strong> · Phone:{' '}
                <strong className="text-[var(--color-text-primary)]">{contactPhone}</strong>
              </p>
            </section>
          </>
        )}

        {key === 'terms' && (
          <>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">1. Server-Verified Pricing &amp; Stock</h2>
              <p className="mt-1">
                All prices on {storeName} are listed in Indian Rupees (INR / ₹). Final line totals,
                coupon discounts, applicable GST (only when GST registration is configured), shipping
                charges, and stock availability are validated authoritatively on the server during checkout.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">2. Order Confirmation &amp; Payment</h2>
              <p className="mt-1">
                Submitting checkout creates an order in <strong>Pending</strong> status with payment
                marked <strong>Unpaid</strong>. Online payment gateways are not active in Phase 2.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">3. Governing Policy Notice</h2>
              <p className="mt-1 rounded-xl border border-amber-300/40 bg-amber-500/10 p-3 text-xs text-[var(--color-text-primary)]">
                Placeholder Notice: Formal legal terms, jurisdiction details, and GST registration
                particulars (currently GST registered:{' '}
                <strong>{business?.is_gst_registered ? 'Yes' : 'Not configured yet'}</strong>) require
                administrator finalization prior to commercial launch.
              </p>
            </section>
          </>
        )}

        {key === 'returns' && (
          <>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">1. Self-Service Cancellation</h2>
              <p className="mt-1">
                Customers can self-cancel orders that are still in <strong>Pending</strong> or{' '}
                <strong>Confirmed</strong> status directly from{' '}
                <Link to="/account/orders" className="font-semibold text-[var(--color-brand-primary)] hover:underline">
                  My Orders
                </Link>
                . Reserved inventory is automatically released back to stock upon cancellation.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">2. Return Requests After Delivery</h2>
              <p className="mt-1">
                Once an order reaches <strong>Delivered</strong> status, customers can submit a
                return request with a reason directly from the Order Detail page. Store administrators
                review and process approved returns manually.
              </p>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">3. Refund Window &amp; Support</h2>
              <p className="mt-1 rounded-xl border border-amber-300/40 bg-amber-500/10 p-3 text-xs text-[var(--color-text-primary)]">
                Placeholder Notice: Exact return window days and refund settlement timelines must be
                configured by the {storeName} administrator before commercial operation. Support contact:{' '}
                <strong>{contactEmail}</strong>.
              </p>
            </section>
          </>
        )}

        {key === 'shipping' && (
          <>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">1. Current Configured Shipping Rule</h2>
              <div className="mt-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 text-xs text-[var(--color-text-primary)]">
                {!shipping || !shipping.is_active || shipping.shipping_mode === 'unconfigured' ? (
                  <p>
                    Shipping charges are currently <strong>not configured (₹0)</strong> by the store
                    administrator. Any updated shipping rules configured in Admin Panel will appear
                    automatically here and at checkout.
                  </p>
                ) : shipping.shipping_mode === 'flat_rate' ? (
                  <p>
                    Flat-rate India shipping: <strong>{formatINR(shipping.flat_rate_inr || 0)}</strong> per order.
                  </p>
                ) : (
                  <p>
                    Standard shipping <strong>{formatINR(shipping.flat_rate_inr || 0)}</strong>; free
                    shipping on orders of{' '}
                    <strong>{formatINR(shipping.free_shipping_threshold_inr || 0)}</strong> or more.
                  </p>
                )}
                {shipping?.shipping_policy_note && (
                  <p className="mt-2 text-[var(--color-text-secondary)]">{shipping.shipping_policy_note}</p>
                )}
              </div>
            </section>
            <section>
              <h2 className="text-base font-bold text-[var(--color-text-primary)]">2. Order Tracking</h2>
              <p className="mt-1">
                Order status milestones (Pending → Confirmed → Packed → Shipped → Delivered) and
                manual courier tracking references entered by {storeName} staff are displayed in real
                time on your Order Detail page.
              </p>
            </section>
          </>
        )}
      </Card>
    </div>
  )
}
