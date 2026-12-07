import {
  applyStrictCors,
  getRazorpayConfig,
  getSupabaseAdmin,
  parseJsonBody,
  razorpayRequest,
  requireAuthorizedStaff,
} from './_lib/server.js'

/**
 * POST /api/razorpay-reconcile
 * Admin/Finance-authorized payment reconciliation against live Razorpay API.
 * Strictly matches using stored provider_order_id / provider_payment_id (never by amount alone).
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { keyId, keySecret } = getRazorpayConfig()
  if (!supabaseAdmin || !keyId || !keySecret) {
    return res.status(503).json({ error: 'Reconciliation backend secrets are not configured.' })
  }

  try {
    const { user } = await requireAuthorizedStaff(req, supabaseAdmin, ['orders.read', 'reports.read'])
    const body = parseJsonBody(req)
    const orderId = String(body.orderId || '').trim()
    if (!orderId) {
      return res.status(400).json({ error: 'orderId is required.' })
    }

    const { data: order, error: ordErr } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, payment_status, grand_total, razorpay_order_id')
      .eq('id', orderId)
      .maybeSingle()

    if (ordErr) throw ordErr
    if (!order) return res.status(404).json({ error: 'Order not found.' })

    const { data: attempts } = await supabaseAdmin
      .from('payment_attempts')
      .select('provider_order_id')
      .eq('order_id', order.id)
      .order('created_at', { ascending: false })

    const providerOrderId = order.razorpay_order_id || attempts?.[0]?.provider_order_id || null
    if (!providerOrderId) {
      return res.status(400).json({ error: 'No Razorpay Order ID recorded for this order.' })
    }

    const rzpPayments = await razorpayRequest(`/orders/${encodeURIComponent(providerOrderId)}/payments`, {
      method: 'GET',
      keyId,
      keySecret,
    })

    const items = Array.isArray(rzpPayments?.items) ? rzpPayments.items : []
    const captured = items.find((p) => p.status === 'captured')
    const authorized = items.find((p) => p.status === 'authorized')
    const latestFailed = items.find((p) => p.status === 'failed')
    const chosen = captured || authorized || latestFailed || null

    let resolvedStatus = order.payment_status
    let actionTaken = 'checked_no_change'

    if (chosen) {
      const targetStatus =
        chosen.status === 'captured' ? 'paid' : chosen.status === 'authorized' ? 'authorized' : 'failed'

      const { data: finalized, error: finErr } = await supabaseAdmin.rpc('internal_finalize_razorpay_payment', {
        p_order_id: order.id,
        p_provider_order_id: providerOrderId,
        p_provider_payment_id: chosen.id,
        p_payment_method: chosen.method || 'razorpay',
        p_amount_paise: Number(chosen.amount),
        p_payment_status: targetStatus,
        p_verified_via: 'reconciliation',
        p_failure_code: chosen.error_code || null,
        p_failure_reason: chosen.error_description || null,
        p_safe_metadata: { reconciled_by: user.id, razorpay_status: chosen.status },
      })
      if (finErr) throw finErr
      resolvedStatus = finalized?.payment_status || targetStatus
      actionTaken = `synced_${targetStatus}`
    }

    await supabaseAdmin.from('payment_reconciliation_logs').insert({
      order_id: order.id,
      provider_order_id: providerOrderId,
      provider_payment_id: chosen?.id || null,
      previous_status: order.payment_status,
      resolved_status: resolvedStatus,
      action_taken: actionTaken,
      notes: `Found ${items.length} payment(s) under ${providerOrderId}`,
      actor_id: user.id,
    })

    await supabaseAdmin.from('activity_logs').insert({
      actor_id: user.id,
      action: 'payment.reconciled',
      entity_type: 'order',
      entity_id: order.id,
      before_data: { payment_status: order.payment_status },
      after_data: { payment_status: resolvedStatus, provider_order_id: providerOrderId, action_taken: actionTaken },
    })

    return res.status(200).json({
      order_id: order.id,
      provider_order_id: providerOrderId,
      previous_status: order.payment_status,
      resolved_status: resolvedStatus,
      razorpay_payment_count: items.length,
      action_taken: actionTaken,
    })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Reconciliation failed.' })
  }
}
