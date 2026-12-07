import {
  applyStrictCors,
  getRazorpayConfig,
  getSupabaseAdmin,
  parseJsonBody,
  razorpayRequest,
  requireAuthenticatedUser,
} from './_lib/server.js'

/**
 * POST /api/razorpay-order
 * Authenticates the Supabase user, reads authoritative payable amount directly from PostgreSQL,
 * creates a Razorpay Order in integer paise, records payment_attempts, and returns only public checkout params.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { keyId, keySecret, mode } = getRazorpayConfig()

  if (!supabaseAdmin || !keyId || !keySecret) {
    return res.status(503).json({
      error:
        'Server-side payment backend is not fully configured yet (requires SUPABASE_SERVICE_ROLE_KEY, RAZORPAY_KEY_ID, and RAZORPAY_KEY_SECRET in Vercel server environment variables).',
      missingBackendConfig: true,
    })
  }

  try {
    const user = await requireAuthenticatedUser(req, supabaseAdmin)
    const body = parseJsonBody(req)
    const orderId = String(body.orderId || '').trim()
    const selectedMode = String(body.selectedMode || 'all').trim().slice(0, 32)

    if (!orderId) {
      return res.status(400).json({ error: 'Internal orderId is required.' })
    }

    const [{ data: order, error: ordErr }, { data: biz }] = await Promise.all([
      supabaseAdmin
        .from('orders')
        .select('id, order_number, customer_id, order_status, payment_status, currency_code, grand_total')
        .eq('id', orderId)
        .eq('customer_id', user.id)
        .maybeSingle(),
      supabaseAdmin
        .from('business_settings')
        .select('razorpay_enabled, razorpay_mode')
        .eq('id', true)
        .maybeSingle(),
    ])

    if (ordErr) throw ordErr
    if (!order) {
      return res.status(404).json({ error: 'Order not found for your account.' })
    }
    if (biz && biz.razorpay_enabled === false) {
      return res.status(400).json({ error: 'Online Razorpay payments are currently disabled in store settings.' })
    }
    if (order.payment_status === 'paid') {
      return res.status(409).json({ error: 'This order is already paid.' })
    }
    if (['cancelled', 'returned', 'refunded'].includes(order.order_status)) {
      return res.status(400).json({ error: 'Cannot initiate payment for a cancelled or refunded order.' })
    }

    // Authoritative integer paise strictly from database grand_total (never from browser!)
    const amountPaise = Math.round(Number(order.grand_total) * 100)
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      return res.status(400).json({ error: 'Order payable total must be at least ₹1.00 (100 paise).' })
    }

    const currency = (order.currency_code || 'INR').toUpperCase()
    const rzpOrder = await razorpayRequest('/orders', {
      method: 'POST',
      keyId,
      keySecret,
      body: {
        amount: amountPaise,
        currency,
        receipt: order.order_number.slice(0, 40),
        notes: {
          buyzen_order_id: order.id,
          buyzen_order_number: order.order_number,
        },
      },
    })

    // Record payment attempt & bind Razorpay Order ID to internal order
    await Promise.all([
      supabaseAdmin.from('payment_attempts').insert({
        order_id: order.id,
        customer_id: user.id,
        provider: 'razorpay',
        provider_order_id: rzpOrder.id,
        amount_paise: amountPaise,
        currency_code: currency,
        status: 'created',
        selected_mode: selectedMode,
      }),
      supabaseAdmin
        .from('orders')
        .update({ razorpay_order_id: rzpOrder.id })
        .eq('id', order.id),
    ])

    return res.status(200).json({
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      currency,
      keyId,
      mode,
      orderNumber: order.order_number,
    })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Could not create Razorpay order.' })
  }
}
