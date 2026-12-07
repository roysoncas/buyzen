import {
  applyStrictCors,
  dispatchTransactionalEmail,
  getCanonicalAppUrl,
  getRazorpayConfig,
  getSupabaseAdmin,
  parseJsonBody,
  razorpayRequest,
  requireAuthorizedStaff,
} from './_lib/server.js'

/**
 * POST /api/razorpay-refund
 * Admin/Finance-authorized Razorpay refund initiation (full or partial).
 * Validates captured balance minus prior refunds so duplicate/over-refunds are impossible.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { keyId, keySecret } = getRazorpayConfig()
  if (!supabaseAdmin || !keyId || !keySecret) {
    return res.status(503).json({ error: 'Refund backend secrets are not configured.' })
  }

  try {
    const { user } = await requireAuthorizedStaff(req, supabaseAdmin, ['orders.update', 'reports.read'])
    const body = parseJsonBody(req)
    const paymentRecordId = String(body.paymentRecordId || '').trim()
    const amountInr = Number(body.amountInr)
    const reason = String(body.reason || '').trim()
    const restockApproved = Boolean(body.restockApproved)

    if (!paymentRecordId || !Number.isFinite(amountInr) || amountInr <= 0) {
      return res.status(400).json({ error: 'Valid paymentRecordId and positive refund amount are required.' })
    }
    if (reason.length < 3) {
      return res.status(400).json({ error: 'Refund reason must be at least 3 characters.' })
    }

    const { data: payRec, error: payErr } = await supabaseAdmin
      .from('payment_records')
      .select('id, order_id, customer_id, provider_payment_id, amount, currency_code, status, refunded_amount')
      .eq('id', paymentRecordId)
      .maybeSingle()

    if (payErr) throw payErr
    if (!payRec || !payRec.provider_payment_id) {
      return res.status(404).json({ error: 'Captured Razorpay payment record not found.' })
    }
    if (!['paid', 'partially_refunded'].includes(payRec.status)) {
      return res.status(400).json({ error: `Payments in status "${payRec.status}" are not eligible for refund.` })
    }

    const { data: priorRefunds } = await supabaseAdmin
      .from('refunds')
      .select('amount, status')
      .eq('payment_record_id', payRec.id)
      .in('status', ['pending', 'processed'])

    const alreadyCommitted = (priorRefunds || []).reduce((acc, r) => acc + Number(r.amount || 0), 0)
    const remaining = Math.round((Number(payRec.amount) - alreadyCommitted) * 100) / 100
    const reqPaise = Math.round(amountInr * 100)
    const remPaise = Math.round(remaining * 100)

    if (reqPaise < 100 || reqPaise > remPaise) {
      return res.status(400).json({
        error: `Refund amount exceeds refundable balance (remaining: ₹${remaining.toFixed(2)}).`,
      })
    }

    const rzpRefund = await razorpayRequest(`/payments/${encodeURIComponent(payRec.provider_payment_id)}/refund`, {
      method: 'POST',
      keyId,
      keySecret,
      body: {
        amount: reqPaise,
        speed: 'normal',
        notes: {
          buyzen_order_id: payRec.order_id,
          reason: reason.slice(0, 120),
        },
      },
    })

    const refundType = reqPaise === Math.round(Number(payRec.amount) * 100) ? 'full' : 'partial'
    const refStatus = rzpRefund.status === 'processed' ? 'processed' : 'pending'

    const { data: insertedRefund, error: refErr } = await supabaseAdmin
      .from('refunds')
      .insert({
        order_id: payRec.order_id,
        payment_record_id: payRec.id,
        provider: 'razorpay',
        provider_refund_id: rzpRefund.id,
        amount: reqPaise / 100,
        amount_paise: reqPaise,
        currency_code: payRec.currency_code || 'INR',
        refund_type: refundType,
        status: refStatus,
        reason,
        restock_approved: restockApproved,
        initiated_by: user.id,
        processed_at: refStatus === 'processed' ? new Date().toISOString() : null,
        safe_metadata: { razorpay_status: rzpRefund.status, speed_processed: rzpRefund.speed_processed || null },
      })
      .select()
      .single()

    if (refErr) throw refErr

    const newTotalRefunded = Math.round((alreadyCommitted + reqPaise / 100) * 100) / 100
    const nextPayStatus =
      refStatus === 'processed'
        ? newTotalRefunded >= Number(payRec.amount)
          ? 'refunded'
          : 'partially_refunded'
        : 'refund_pending'

    await Promise.all([
      supabaseAdmin
        .from('payment_records')
        .update({ refunded_amount: newTotalRefunded, status: nextPayStatus })
        .eq('id', payRec.id),
      supabaseAdmin
        .from('orders')
        .update({ payment_status: nextPayStatus })
        .eq('id', payRec.order_id),
      supabaseAdmin.from('activity_logs').insert({
        actor_id: user.id,
        action: 'payment.refund_initiated',
        entity_type: 'refund',
        entity_id: insertedRefund.id,
        after_data: {
          order_id: payRec.order_id,
          provider_refund_id: rzpRefund.id,
          amount: reqPaise / 100,
          refund_type: refundType,
          restock_approved: restockApproved,
        },
      }),
    ])

    // Notify customer via email if configured
    const { data: buyer } = payRec.customer_id
      ? await supabaseAdmin.from('user_profiles').select('email').eq('id', payRec.customer_id).maybeSingle()
      : { data: null }
    if (buyer?.email) {
      const appUrl = getCanonicalAppUrl()
      await dispatchTransactionalEmail(supabaseAdmin, {
        recipientEmail: buyer.email,
        eventType: 'refund_notification',
        orderId: payRec.order_id,
        subject: `BUYZEN Refund Initiated — ₹${(reqPaise / 100).toFixed(2)}`,
        html: `<p>A ${refundType} refund of <strong>₹${(reqPaise / 100).toFixed(2)}</strong> (Ref: ${rzpRefund.id}) has been initiated. <a href="${appUrl}/account/orders/${payRec.order_id}">View order status</a>.</p>`,
      })
    }

    return res.status(200).json({ refund: insertedRefund, payment_status: nextPayStatus })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Could not initiate refund.' })
  }
}
