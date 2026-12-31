import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, CreditCard, Lock, MapPin, ShieldCheck, Tag } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatINR } from '../../lib/formatters'
import { initiateVerifiedRazorpayPayment, RAZORPAY_PAYMENT_MODES } from '../../lib/razorpayService'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { PaymentModeSelector } from './components/PaymentModeSelector'
import {
  listCustomerAddresses,
  previewCustomerCheckout,
  saveCustomerAddress,
  validateIndianAddress,
} from './services/accountService'
import { useStore } from './StoreContext'

export function CheckoutPage() {
  const { user, profile } = useAuth()
  const { cartItems, cartSubtotal, refreshCartAndWishlist } = useStore()
  const toast = useToast()

  const [savedAddresses, setSavedAddresses] = useState([])
  const [selectedAddrId, setSelectedAddrId] = useState('new')
  const [saveNewAddr, setSaveNewAddr] = useState(true)

  const [recipientName, setRecipientName] = useState(profile?.full_name || '')
  const [phone, setPhone] = useState('')
  const [addressLine1, setAddressLine1] = useState('')
  const [addressLine2, setAddressLine2] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [pincode, setPincode] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [notes, setNotes] = useState('')
  const [paymentMode, setPaymentMode] = useState('all')

  const [preview, setPreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [payingOnline, setPayingOnline] = useState(false)
  const [confirmedOrder, setConfirmedOrder] = useState(null)

  const applySavedAddress = useCallback((addr) => {
    setSelectedAddrId(addr.id)
    setRecipientName(addr.recipient_name || '')
    setPhone(addr.phone || '')
    setAddressLine1(addr.address_line1 || '')
    setAddressLine2(addr.address_line2 || '')
    setCity(addr.city || '')
    setStateName(addr.state || '')
    setPincode(addr.pincode || '')
  }, [])

  // Load saved addresses once user is authenticated
  useEffect(() => {
    if (!user) return
    let active = true
    listCustomerAddresses(user.id)
      .then((list) => {
        if (!active) return
        setSavedAddresses(list)
        if (list.length > 0) {
          const def = list.find((a) => a.is_default_shipping) || list[0]
          applySavedAddress(def)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user, applySavedAddress])

  // Server-authoritative live checkout preview
  const refreshPreview = useCallback(
    async (stateVal, couponVal) => {
      if (!user || cartItems.length === 0) return
      setLoadingPreview(true)
      try {
        const res = await previewCustomerCheckout(stateVal, couponVal)
        setPreview(res)
      } catch {
        setPreview(null)
      } finally {
        setLoadingPreview(false)
      }
    },
    [user, cartItems.length],
  )

  useEffect(() => {
    void refreshPreview(stateName, appliedCoupon)
  }, [refreshPreview, stateName, appliedCoupon, cartItems])

  const runRazorpayForOrder = useCallback(
    async (orderObj, modeOverride = paymentMode) => {
      setPayingOnline(true)
      try {
        const result = await initiateVerifiedRazorpayPayment({
          order: orderObj,
          selectedMode: modeOverride === 'cod' ? 'all' : modeOverride,
          customer: {
            name: recipientName.trim() || profile?.full_name || '',
            email: user?.email || profile?.email || '',
            phone: phone.trim(),
          },
        })

        if (result.status === 'paid') {
          setConfirmedOrder((prev) => ({
            ...prev,
            order_status: result.order_status || 'confirmed',
            payment_status: 'paid',
            payment_method: result.payment_method,
            provider_payment_id: result.provider_payment_id,
            invoice_id: result.invoice_id || null,
            invoice_number: result.invoice_number || null,
          }))
          toast.success(`Payment verified (${result.provider_payment_id})!`)
        } else if (result.status === 'authorized' || result.status === 'verification_pending') {
          setConfirmedOrder((prev) => ({ ...prev, payment_status: result.payment_status || 'pending' }))
          toast.info(
            result.errorDescription ||
              'Payment received and awaiting backend/webhook confirmation. Your order will update automatically.',
          )
        } else if (result.status === 'failed') {
          setConfirmedOrder((prev) => ({ ...prev, payment_status: 'failed' }))
          toast.error(result.errorDescription || 'Payment failed. You can retry with any Razorpay mode below.')
        } else {
          toast.info('Payment window closed. Your order remains pending — click Pay Now whenever ready.')
        }
      } catch (err) {
        toast.error(err?.message || 'Could not launch verified Razorpay Checkout.')
      } finally {
        setPayingOnline(false)
      }
    },
    [paymentMode, recipientName, profile, user, phone, toast],
  )

  if (confirmedOrder) {
    const isPaid = confirmedOrder.payment_status === 'paid'
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card className="p-8 text-center">
          <div
            className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
              isPaid
                ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]'
                : 'bg-[var(--color-brand-soft)] text-[var(--color-brand-primary)]'
            }`}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-extrabold">
            {isPaid ? 'Order Placed & Paid Successfully!' : 'Order Placed Successfully!'}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Order Number:{' '}
            <strong className="font-mono text-[var(--color-text-primary)]">
              {confirmedOrder.order_number}
            </strong>
          </p>
          <p className="tabular-nums mt-1 text-lg font-extrabold text-[var(--color-brand-primary)]">
            Verified Grand Total: {formatINR(confirmedOrder.grand_total)}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <Badge tone={confirmedOrder.order_status === 'confirmed' ? 'success' : 'brand'}>
              Order: {String(confirmedOrder.order_status).replace(/_/g, ' ')}
            </Badge>
            <Badge tone={isPaid ? 'success' : confirmedOrder.payment_status === 'failed' ? 'danger' : 'warning'}>
              Payment: {confirmedOrder.payment_status}
            </Badge>
            {confirmedOrder.payment_method && (
              <Badge tone="neutral">Mode: {String(confirmedOrder.payment_method).toUpperCase()}</Badge>
            )}
          </div>
          {confirmedOrder.provider_payment_id && (
            <p className="mt-2 font-mono text-xs text-[var(--color-text-muted)]">
              Razorpay Payment ID: {confirmedOrder.provider_payment_id}
              {confirmedOrder.invoice_number ? ` · Invoice: ${confirmedOrder.invoice_number}` : ''}
            </p>
          )}

          {!isPaid && (
            <div className="mt-6 space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 p-4 text-left">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {confirmedOrder.payment_status === 'failed'
                  ? 'Retry Payment with Razorpay (All Modes)'
                  : 'Complete Online Payment Now (Razorpay Test / Live)'}
              </p>
              {Number(confirmedOrder.grand_total) >= 50000 && (
                <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-signal-amber)]/40 bg-[var(--color-warning-bg)] px-3 py-2 text-[11.5px] text-[var(--color-text-primary)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
                  <span>
                    High-value order ({formatINR(confirmedOrder.grand_total)}): some Razorpay Test Mode accounts, UPI apps, or wallets cap single transactions at ₹50,000. If a method fails with &ldquo;Amount exceeds maximum&rdquo;, try <strong>Cards</strong> or <strong>Netbanking</strong>, or raise the limit in Razorpay Dashboard.
                  </span>
                </div>
              )}
              <PaymentModeSelector
                value={paymentMode === 'cod' ? 'all' : paymentMode}
                onChange={setPaymentMode}
                includeCod={false}
                compact
              />
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={payingOnline}
                onClick={() => runRazorpayForOrder(confirmedOrder, paymentMode === 'cod' ? 'all' : paymentMode)}
                className="w-full"
              >
                <CreditCard className="h-4 w-4" />
                Pay {formatINR(confirmedOrder.grand_total)} Now with Razorpay
              </Button>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={`/account/orders/${confirmedOrder.id}`}>
              <Button variant={isPaid ? 'primary' : 'secondary'}>View Order &amp; Status Timeline</Button>
            </Link>
            <Link to="/shop">
              <Button variant="secondary">Continue Shopping</Button>
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <EmptyState
          title="Sign in to complete checkout"
          description="Your cart items are saved safely and will merge automatically into your account when you sign in or register."
          action={
            <Link to="/login?redirect=/checkout">
              <Button variant="primary">Sign In / Create Account</Button>
            </Link>
          }
        />
      </div>
    )
  }

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <EmptyState
          title="Your cart is empty"
          description="Add electronics to your cart before proceeding to checkout."
          action={
            <Link to="/shop">
              <Button variant="primary" size="sm">Browse Shop</Button>
            </Link>
          }
        />
      </div>
    )
  }

  const handleApplyCoupon = () => {
    setAppliedCoupon(couponInput.trim().toUpperCase())
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault()
    const shippingAddress = {
      recipient_name: recipientName.trim(),
      phone: phone.trim(),
      address_line1: addressLine1.trim(),
      address_line2: addressLine2.trim() || null,
      city: city.trim(),
      state: stateName.trim(),
      pincode: pincode.trim(),
      country: 'India',
    }
    const validationErr = validateIndianAddress(shippingAddress)
    if (validationErr) {
      toast.error(validationErr)
      return
    }

    setPlacing(true)
    try {
      if (selectedAddrId === 'new' && saveNewAddr) {
        await saveCustomerAddress(user.id, {
          ...shippingAddress,
          label: 'Home',
          is_default_shipping: savedAddresses.length === 0,
          is_default_billing: savedAddresses.length === 0,
        }).catch(() => {})
      }

      const { data, error } = await supabase.rpc('customer_place_order', {
        p_shipping_address: shippingAddress,
        p_billing_address: shippingAddress,
        p_coupon_code: appliedCoupon || couponInput.trim().toUpperCase() || null,
        p_customer_notes: notes.trim() || null,
      })
      if (error) throw error

      setConfirmedOrder(data)
      await refreshCartAndWishlist()

      const selectedModeMeta = RAZORPAY_PAYMENT_MODES.find((m) => m.id === paymentMode)
      if (selectedModeMeta?.isOnline) {
        await runRazorpayForOrder(data, paymentMode)
      } else {
        toast.success(`Order ${data.order_number} placed (Cash on Delivery)!`)
      }
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not place order.'))
    } finally {
      setPlacing(false)
    }
  }

  const unavailableItems = preview?.unavailable_items || []
  const blocked = unavailableItems.length > 0

  return (
    <div className="mx-auto max-w-[var(--container-max)] px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Checkout</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          All prices, coupon rules, GST (when configured), shipping, and stock are verified authoritatively in PostgreSQL.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="space-y-5 p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <MapPin className="h-4 w-4 text-[var(--color-brand-primary)]" />
              Delivery Address (India)
            </h2>
            {savedAddresses.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedAddrId('new')
                  setAddressLine1('')
                  setAddressLine2('')
                  setCity('')
                  setStateName('')
                  setPincode('')
                }}
                className="cursor-pointer text-xs font-bold text-[var(--color-brand-primary)] hover:underline"
              >
                + Use a different address
              </button>
            )}
          </div>

          {/* Saved Address Quick Selector */}
          {savedAddresses.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {savedAddresses.map((addr) => {
                const chosen = selectedAddrId === addr.id
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className={`cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                      chosen
                        ? 'border-[var(--color-brand-primary)] bg-[var(--color-brand-soft)]/50'
                        : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 hover:border-[var(--color-brand-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">{addr.recipient_name}</span>
                      <Badge tone={chosen ? 'brand' : 'neutral'}>{addr.label || 'Home'}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-[var(--color-text-secondary)]">
                      {addr.address_line1}, {addr.city}, {addr.state} — {addr.pincode}
                    </p>
                  </button>
                )
              })}
            </div>
          )}

          <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Recipient Full Name" htmlFor="chk-name" required>
                <Input
                  id="chk-name"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  required
                />
              </Field>
              <Field label="Indian Mobile Number" htmlFor="chk-phone" required>
                <Input
                  id="chk-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile (e.g. 9876543210)"
                  required
                />
              </Field>
            </div>

            <Field label="Address Line 1" htmlFor="chk-a1" required>
              <Input
                id="chk-a1"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="House/Flat no., Street, Area"
                required
              />
            </Field>

            <Field label="Address Line 2 (Optional)" htmlFor="chk-a2">
              <Input
                id="chk-a2"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                placeholder="Landmark"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="City" htmlFor="chk-city" required>
                <Input id="chk-city" value={city} onChange={(e) => setCity(e.target.value)} required />
              </Field>
              <Field label="State" htmlFor="chk-state" required>
                <Input
                  id="chk-state"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="e.g. Karnataka"
                  required
                />
              </Field>
              <Field label="PIN Code" htmlFor="chk-pin" required>
                <Input
                  id="chk-pin"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="6-digit PIN"
                  maxLength={6}
                  required
                />
              </Field>
            </div>

            {selectedAddrId === 'new' && (
              <Checkbox
                id="chk-save-addr"
                label="Save this address to my account for future orders"
                checked={saveNewAddr}
                onChange={setSaveNewAddr}
              />
            )}

            <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <Field label="Promo / Coupon Code (Optional)" htmlFor="chk-coupon">
                    <Input
                      id="chk-coupon"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Enter coupon code"
                    />
                  </Field>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  loading={loadingPreview}
                  onClick={handleApplyCoupon}
                >
                  <Tag className="h-4 w-4" />
                  Apply Coupon
                </Button>
                {appliedCoupon && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCouponInput('')
                      setAppliedCoupon('')
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>

              {preview?.coupon_message && (
                <p
                  className={`font-mono-tech text-[11px] font-semibold ${
                    preview.coupon_valid ? 'text-[var(--color-success)]' : 'text-[var(--color-danger)]'
                  }`}
                >
                  {preview.coupon_message}
                </p>
              )}

              <Field label="Delivery Instructions (Optional)" htmlFor="chk-notes">
                <Textarea
                  id="chk-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional delivery note for staff"
                />
              </Field>
            </div>

            <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  <CreditCard className="h-4 w-4 text-[var(--color-brand-primary)]" />
                  Payment Method (Razorpay{preview?.cod_enabled ? ' + COD' : ''})
                </h3>
                <Badge tone="brand">UPI · Cards · Netbanking · Wallets · EMI</Badge>
              </div>
              <PaymentModeSelector
                value={paymentMode === 'cod' && !preview?.cod_enabled ? 'all' : paymentMode}
                onChange={setPaymentMode}
                includeCod={Boolean(preview?.cod_enabled)}
              />
            </div>
          </form>
        </Card>

        <Card className="h-fit space-y-4 p-6 lg:col-span-5">
          <h2 className="text-base font-bold">Order Summary ({cartItems.length} items)</h2>

          {blocked && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4" />
                Cannot place order — stock issue:
              </div>
              <ul className="mt-1 list-disc pl-5">
                {unavailableItems.map((u, idx) => (
                  <li key={idx}>
                    {u.product_name}: {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ul className="divide-y divide-[var(--color-border)] text-sm">
            {cartItems.map((item) => {
              const p = item.products || {}
              const unit = item.product_variants?.selling_price_override ?? p.selling_price ?? 0
              return (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      {item.product_variants?.variant_name ? `${item.product_variants.variant_name} · ` : ''}
                      Qty {item.quantity} × {formatINR(unit)}
                    </p>
                  </div>
                  <span className="tabular-nums font-bold">
                    {formatINR(Number(unit) * Number(item.quantity))}
                  </span>
                </li>
              )
            })}
          </ul>

          <dl className="space-y-2 border-t border-[var(--color-border)] pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--color-text-secondary)]">Verified Subtotal</dt>
              <dd className="tabular-nums font-bold">{formatINR(preview?.subtotal ?? cartSubtotal)}</dd>
            </div>

            {Number(preview?.discount_total || 0) > 0 && (
              <div className="flex justify-between text-[var(--color-success)]">
                <dt>Coupon Discount</dt>
                <dd className="tabular-nums font-bold">-{formatINR(preview.discount_total)}</dd>
              </div>
            )}

            {preview?.is_gst_registered && (
              <>
                <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                  <dt>
                    Taxable Value ({preview.tax_pricing_mode === 'tax_inclusive' ? 'GST Incl.' : 'GST Excl.'})
                  </dt>
                  <dd className="tabular-nums">{formatINR(preview.taxable_amount)}</dd>
                </div>
                {Number(preview.cgst_total) > 0 && (
                  <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                    <dt>CGST</dt>
                    <dd className="tabular-nums">{formatINR(preview.cgst_total)}</dd>
                  </div>
                )}
                {Number(preview.sgst_total) > 0 && (
                  <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                    <dt>SGST</dt>
                    <dd className="tabular-nums">{formatINR(preview.sgst_total)}</dd>
                  </div>
                )}
                {Number(preview.igst_total) > 0 && (
                  <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                    <dt>IGST</dt>
                    <dd className="tabular-nums">{formatINR(preview.igst_total)}</dd>
                  </div>
                )}
              </>
            )}

            <div className="flex justify-between">
              <dt className="text-[var(--color-text-secondary)]">Shipping</dt>
              <dd className="tabular-nums font-bold">
                {preview ? formatINR(preview.shipping_charge) : 'Calculated on submit'}
              </dd>
            </div>

            {Number(preview?.shipping_tax_amount || 0) > 0 && (
              <div className="flex justify-between text-xs text-[var(--color-text-secondary)]">
                <dt>Shipping GST</dt>
                <dd className="tabular-nums">{formatINR(preview.shipping_tax_amount)}</dd>
              </div>
            )}

            <div className="flex justify-between border-t border-[var(--color-border)] pt-3 text-base">
              <dt className="font-extrabold">Grand Total</dt>
              <dd className="tabular-nums font-extrabold text-[var(--color-brand-primary)]">
                {formatINR(preview?.grand_total ?? cartSubtotal)}
              </dd>
            </div>
          </dl>

          <div className="flex items-start gap-2 rounded-xl bg-[var(--color-surface-subtle)] p-3 text-xs text-[var(--color-text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-primary)]" />
            <span>
              {paymentMode === 'cod'
                ? 'Cash on Delivery reserves stock now and marks payment unpaid until doorstep collection.'
                : 'Powered by Razorpay Checkout — pay securely via UPI / QR, Credit or Debit Card, Netbanking, Wallets, or EMI / Pay Later.'}
            </span>
          </div>

          <Button
            type="submit"
            form="checkout-form"
            variant="primary"
            size="lg"
            disabled={blocked}
            loading={placing || payingOnline}
            className="w-full"
          >
            <Lock className="h-4 w-4" />
            {paymentMode === 'cod'
              ? `Place COD Order (${formatINR(preview?.grand_total ?? cartSubtotal)})`
              : `Pay ${formatINR(preview?.grand_total ?? cartSubtotal)} via Razorpay`}
          </Button>
        </Card>
      </div>
    </div>
  )
}
