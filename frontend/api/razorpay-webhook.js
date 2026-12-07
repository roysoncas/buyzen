import crypto from 'node:crypto'
import {
  dispatchTransactionalEmail,
  getCanonicalAppUrl,
  getRazorpayConfig,
  getSupabaseAdmin,
  readRawBody,
  verifyWebhookSignature,
} from './_lib/server.js'

export const config = {
  api: {
    bodyParser: false,
  },
}

/**
 * POST /api/razorpay-webhook
 * Server-to-server Razorpay Webhook receiver.
 * Verifies X-Razorpay-Signature against RAZORPAY_WEBHOOK_SECRET on exact raw bytes,
 * enforces idempotency via public.razorpay_webhook_events(event_id), and updates
 * payments, orders, invoices, and refunds safely even on duplicate or out-of-order delivery.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { webhookSecret } = getRazorpayConfig()

  if (!supabaseAdmin || !webhookSecret) {
    return res.status(503).json({ error: 'Webhook backend secrets are not configured.' })
  }

  let rawBody
  try {
    rawBody = await readRawBody(req)
  } catch {
    return res.status(400).json({ error: 'Could not read raw request body.' })
  }

  const signature = req.headers['x-razorpay-signature']
  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return res.status(401).json({ error: 'Invalid Razorpay webhook signature.' })
  }

  let payload
  try {
    payload = JSON.parse(rawBody.toString('utf8'))
  } catch {
    return res.status(400).json({ error: 'Malformed JSON payload.' })
  }

  const eventType = String(payload?.event || 'unknown')
  const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex')
  const eventId = String(req.headers['x-razorpay-event-id'] || `hash:${payloadHash}`)
  const paymentEntity = payload?.payload?.payment?.entity || null
  const refundEntity = payload?.payload?.refund?.entity || null
  const orderEntity = payload?.payload?.order?.entity || null

  const providerOrderId = paymentEntity?.order_id || orderEntity?.id || null
  const providerPaymentId = paymentEntity?.id || refundEntity?.payment_id || null
  const providerRefundId = refundEntity?.id || null

  // Idempotency check: insert event_id first
  const { data: existingEvent } = await supabaseAdmin
    .from('razorpay_webhook_events')
    .select('id, processing_status')
    .eq('event_id', eventId)
    .maybeSingle()

  if (existingEvent) {
    return res.status(200).json({ ok: true, duplicate: true, event_id: eventId })
  }

  const { error: logErr } = await supabaseAdmin.from('razorpay_webhook_events').insert({
    event_id: eventId,
    event_type: eventType,
    provider_order_id: providerOrderId,
    provider_payment_id: providerPaymentId,
    provider_refund_id: providerRefundId,
    payload_hash: payloadHash,
    processing_status: 'received',
  })

  if (logErr) {
    // Unique violation under concurrent webhook delivery -> treat as idempotent duplicate
    if (logErr.code === '23505') {
      return res.status(200).json({ ok: true, duplicate: true })
    }
    return res.status(500).json({ error: 'Failed to log webhook event.' })
  }

  try {
    // Locate internal order via verified Razorpay order reference or payment notes
    let internalOrderId = paymentEntity?.notes?.buyzen_order_id || orderEntity?.notes?.buyzen_order_id || null

    if (!internalOrderId && providerOrderId) {
      const { data: att } = await supabaseAdmin
        .from('payment_attempts')
        .select('order_id')
        .eq('provider_order_id', providerOrderId)
        .maybeSingle()
      internalOrderId = att?.order_id || null
    }
    if (!internalOrderId && providerOrderId) {
      const { data: ord } = await supabaseAdmin
        .from('orders')
        .select('id')
        .eq('razorpay_order_id', providerOrderId)
        .maybeSingle()
      internalOrderId = ord?.id || null
    }
    if (!internalOrderId && providerPaymentId) {
      const { data: pr } = await supabaseAdmin
        .from('payment_records')
        .select('order_id')
        .eq('provider_payment_id', providerPaymentId)
        .maybeSingle()
      internalOrderId = pr?.order_id || null
    }

    if (['payment.authorized', 'payment.captured', 'payment.failed', 'order.paid'].includes(eventType)) {
      if (!internalOrderId) {
        await supabaseAdmin
          .from('razorpay_webhook_events')
          .update({ processing_status: 'ignored', error_message: 'Unmatched Razorpay order reference', processed_at: new Date().toISOString() })
          .eq('event_id', eventId)
        return res.status(200).json({ ok: true, ignored: true })
      }

      const mappedStatus =
        eventType === 'payment.captured' || eventType === 'order.paid'
          ? 'paid'
          : eventType === 'payment.authorized'
            ? 'authorized'
            : 'failed'

      const amountPaise = Number(paymentEntity?.amount || orderEntity?.amount_paid || 0) || null

      const { data: finalized, error: finErr } = await supabaseAdmin.rpc('internal_finalize_razorpay_payment', {
        p_order_id: internalOrderId,
        p_provider_order_id: providerOrderId,
        p_provider_payment_id: providerPaymentId,
        p_payment_method: paymentEntity?.method || 'razorpay',
        p_amount_paise: amountPaise,
        p_payment_status: mappedStatus,
        p_verified_via: 'webhook',
        p_failure_code: paymentEntity?.error_code || null,
        p_failure_reason: paymentEntity?.error_description || null,
        p_safe_metadata: { webhook_event: eventType, event_id: eventId },
      })
      if (finErr) throw finErr

      if (mappedStatus === 'paid' && !finalized?.already_paid) {
        const { data: ordInfo } = await supabaseAdmin
          .from('orders')
          .select('id, order_number, customer_id, grand_total')
          .eq('id', internalOrderId)
          .maybeSingle()
        const { data: buyer } = ordInfo?.customer_id
          ? await supabaseAdmin.from('user_profiles').select('email').eq('id', ordInfo.customer_id).maybeSingle()
          : { data: null }
        if (buyer?.email && ordInfo) {
          const appUrl = getCanonicalAppUrl()
          await dispatchTransactionalEmail(supabaseAdmin, {
            recipientEmail: buyer.email,
            eventType: 'payment_confirmation',
            orderId: ordInfo.id,
            invoiceId: finalized?.invoice_id || null,
            subject: `BUYZEN Payment Confirmed — ${ordInfo.order_number}`,
            html: `<p>Payment verified via Razorpay for order <strong>${ordInfo.order_number}</strong> (₹${Number(ordInfo.grand_total).toFixed(2)}). <a href="${appUrl}/account/orders/${ordInfo.id}">View order &amp; invoice</a>.</p>`,
          })
        }
      }
    } else if (['refund.created', 'refund.processed', 'refund.failed'].includes(eventType) && refundEntity) {
      const refStatus =
        eventType === 'refund.processed' ? 'processed' : eventType === 'refund.failed' ? 'failed' : 'pending'

      const { data: existingRefund } = await supabaseAdmin
        .from('refunds')
        .select('id, order_id, payment_record_id, amount')
        .eq('provider_refund_id', refundEntity.id)
        .maybeSingle()

      if (existingRefund) {
        await supabaseAdmin
          .from('refunds')
          .update({
            status: refStatus,
            processed_at: refStatus === 'processed' ? new Date().toISOString() : null,
            safe_metadata: { webhook_event: eventType, razorpay_status: refundEntity.status },
          })
          .eq('id', existingRefund.id)

        if (refStatus === 'processed') {
          const { data: payRec } = await supabaseAdmin
            .from('payment_records')
            .select('id, amount')
            .eq('id', existingRefund.payment_record_id)
            .maybeSingle()
          const { data: allProcessed } = await supabaseAdmin
            .from('refunds')
            .select('amount')
            .eq('payment_record_id', existingRefund.payment_record_id)
            .eq('status', 'processed')
          const totalRefunded = (allProcessed || []).reduce((acc, r) => acc + Number(r.amount || 0), 0)
          const nextOrderPayStatus =
            payRec && totalRefunded >= Number(payRec.amount) ? 'refunded' : 'partially_refunded'

          await supabaseAdmin
            .from('payment_records')
            .update({ refunded_amount: totalRefunded, status: nextOrderPayStatus })
            .eq('id', existingRefund.payment_record_id)
          await supabaseAdmin
            .from('orders')
            .update({ payment_status: nextOrderPayStatus })
            .eq('id', existingRefund.order_id)
        }
      }
    }

    await supabaseAdmin
      .from('razorpay_webhook_events')
      .update({ processing_status: 'processed', processed_at: new Date().toISOString() })
      .eq('event_id', eventId)

    return res.status(200).json({ ok: true, event_id: eventId, event: eventType })
  } catch (err) {
    await supabaseAdmin
      .from('razorpay_webhook_events')
      .update({
        processing_status: 'failed',
        error_message: err?.message || 'Webhook processing error',
        processed_at: new Date().toISOString(),
      })
      .eq('event_id', eventId)
    return res.status(500).json({ error: err?.message || 'Webhook handler error' })
  }
}
