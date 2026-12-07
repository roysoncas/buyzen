import {
  applyStrictCors,
  dispatchTransactionalEmail,
  getCanonicalAppUrl,
  getRazorpayConfig,
  getSupabaseAdmin,
  parseJsonBody,
  razorpayRequest,
  requireAuthenticatedUser,
  verifyCheckoutSignature,
} from './_lib/server.js'

/**
 * POST /api/razorpay-verify
 * Verifies Razorpay Checkout HMAC-SHA256 signature, fetches payment from Razorpay API,
 * confirms order ownership, order_id match, integer paise amount, currency, and captured status,
 * then finalizes payment + order confirmation + invoice atomically via service_role RPC.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { keyId, keySecret } = getRazorpayConfig()

  if (!supabaseAdmin || !keyId || !keySecret) {
    return res.status(503).json({
      error: 'Server-side Razorpay verification secrets are not configured.',
    })
  }

  try {
    const user = await requireAuthenticatedUser(req, supabaseAdmin)
    const body = parseJsonBody(req)
    const internalOrderId = String(body.internalOrderId || '').trim()
    const razorpayOrderId = String(body.razorpay_order_id || '').trim()
    const razorpayPaymentId = String(body.razorpay_payment_id || '').trim()
    const razorpaySignature = String(body.razorpay_signature || '').trim()

    if (!internalOrderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ error: 'Missing required Razorpay verification parameters.' })
    }

    // 1. Cryptographic Checkout HMAC-SHA256 verification
    const sigValid = verifyCheckoutSignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret)
    if (!sigValid) {
      return res.status(400).json({ error: 'Invalid Razorpay payment signature.' })
    }

    // 2. Verify internal order ownership & Razorpay order ID binding
    const [{ data: order, error: ordErr }, { data: attempt }] = await Promise.all([
      supabaseAdmin
        .from('orders')
        .select('id, order_number, customer_id, grand_total, currency_code, razorpay_order_id, payment_status')
        .eq('id', internalOrderId)
        .eq('customer_id', user.id)
        .maybeSingle(),
      supabaseAdmin
        .from('payment_attempts')
        .select('id, order_id, provider_order_id, amount_paise')
        .eq('provider_order_id', razorpayOrderId)
        .eq('order_id', internalOrderId)
        .maybeSingle(),
    ])

    if (ordErr) throw ordErr
    if (!order) {
      return res.status(404).json({ error: 'Order not found for authenticated customer.' })
    }
    if (!attempt && order.razorpay_order_id !== razorpayOrderId) {
      return res.status(400).json({ error: 'Razorpay order reference does not match this BUYZEN order.' })
    }

    // 3. Fetch authoritative payment record directly from Razorpay API
    const rzpPayment = await razorpayRequest(`/payments/${encodeURIComponent(razorpayPaymentId)}`, {
      method: 'GET',
      keyId,
      keySecret,
    })

    const expectedPaise = Math.round(Number(order.grand_total) * 100)
    if (rzpPayment.order_id !== razorpayOrderId) {
      return res.status(400).json({ error: 'Razorpay payment order_id mismatch.' })
    }
    if (Number(rzpPayment.amount) !== expectedPaise) {
      return res.status(400).json({
        error: `Payment amount mismatch (expected ${expectedPaise} paise, got ${rzpPayment.amount}).`,
      })
    }
    if (String(rzpPayment.currency || '').toUpperCase() !== String(order.currency_code || 'INR').toUpperCase()) {
      return res.status(400).json({ error: 'Payment currency mismatch.' })
    }

    // Do NOT treat 'authorized' as 'paid' until captured
    let internalStatus = 'pending'
    if (rzpPayment.status === 'captured') {
      internalStatus = 'paid'
    } else if (rzpPayment.status === 'authorized') {
      internalStatus = 'authorized'
    } else if (rzpPayment.status === 'failed') {
      internalStatus = 'failed'
    }

    const { data: finalized, error: finErr } = await supabaseAdmin.rpc('internal_finalize_razorpay_payment', {
      p_order_id: order.id,
      p_provider_order_id: razorpayOrderId,
      p_provider_payment_id: razorpayPaymentId,
      p_payment_method: rzpPayment.method || 'razorpay',
      p_amount_paise: Number(rzpPayment.amount),
      p_payment_status: internalStatus,
      p_verified_via: 'checkout_callback',
      p_failure_code: rzpPayment.error_code || null,
      p_failure_reason: rzpPayment.error_description || null,
      p_safe_metadata: {
        razorpay_status: rzpPayment.status,
        bank: rzpPayment.bank || null,
        wallet: rzpPayment.wallet || null,
        vpa_present: Boolean(rzpPayment.vpa),
        card_network: rzpPayment.card?.network || null,
      },
    })
    if (finErr) throw finErr

    // 4. Trigger idempotent confirmation email (only on first transition to paid)
    if (internalStatus === 'paid' && !finalized?.already_paid && user.email) {
      const appUrl = getCanonicalAppUrl()
      const orderLink = `${appUrl}/account/orders/${order.id}`
      await dispatchTransactionalEmail(supabaseAdmin, {
        recipientEmail: user.email,
        eventType: 'payment_confirmation',
        orderId: order.id,
        invoiceId: finalized?.invoice_id || null,
        subject: `BUYZEN Order Confirmed — ${order.order_number}`,
        html: `
          <h2>Thank you for shopping with BUYZEN!</h2>
          <p>Your payment of <strong>₹${Number(order.grand_total).toFixed(2)}</strong> has been verified.</p>
          <p><strong>Order Number:</strong> ${order.order_number}<br/>
          <strong>Invoice / Receipt:</strong> ${finalized?.invoice_number || 'Issued'}<br/>
          <strong>Payment ID:</strong> ${razorpayPaymentId} (${String(rzpPayment.method || 'razorpay').toUpperCase()})</p>
          <p><a href="${orderLink}">Track your order &amp; download invoice</a></p>
        `,
      })
    }

    return res.status(200).json({
      verified: internalStatus === 'paid',
      payment_status: finalized?.payment_status || internalStatus,
      order_status: finalized?.order_status,
      order_number: finalized?.order_number || order.order_number,
      provider_payment_id: razorpayPaymentId,
      payment_method: finalized?.payment_method || rzpPayment.method || 'razorpay',
      invoice_id: finalized?.invoice_id || null,
      invoice_number: finalized?.invoice_number || null,
    })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Payment verification failed.' })
  }
}
