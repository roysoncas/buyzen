import {
  applyStrictCors,
  getCanonicalAppUrl,
  getRazorpayConfig,
  getSmtpConfig,
  getSupabaseAdmin,
  requireAuthorizedStaff,
} from './_lib/server.js'

/**
 * GET /api/config-status
 * Returns ONLY non-secret boolean configuration readiness flags for Admin Business Settings.
 * Never returns any secret values or keys.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  const { keyId, keySecret, webhookSecret, mode } = getRazorpayConfig()
  const smtp = getSmtpConfig()
  const appUrl = getCanonicalAppUrl()

  if (!supabaseAdmin) {
    return res.status(200).json({
      hasSupabaseServiceRole: false,
      hasRazorpayKeyId: Boolean(keyId),
      hasRazorpayKeySecret: Boolean(keySecret),
      hasRazorpayWebhookSecret: Boolean(webhookSecret),
      hasResendApiKey: Boolean((process.env.RESEND_API_KEY || '').trim()),
      hasSmtpConfig: Boolean(smtp.configured),
      smtpHost: smtp.host || 'smtp.gmail.com',
      razorpayMode: mode,
      webhookEndpointUrl: `${appUrl}/api/razorpay-webhook`,
      appUrl,
    })
  }

  try {
    await requireAuthorizedStaff(req, supabaseAdmin, ['settings.read', 'orders.read', 'reports.read'])
    return res.status(200).json({
      hasSupabaseServiceRole: true,
      hasRazorpayKeyId: Boolean(keyId),
      hasRazorpayKeySecret: Boolean(keySecret),
      hasRazorpayWebhookSecret: Boolean(webhookSecret),
      hasResendApiKey: Boolean((process.env.RESEND_API_KEY || '').trim()),
      hasSmtpConfig: Boolean(smtp.configured),
      smtpHost: smtp.host || 'smtp.gmail.com',
      razorpayMode: mode,
      webhookEndpointUrl: `${appUrl}/api/razorpay-webhook`,
      appUrl,
    })
  } catch (err) {
    return res.status(err.status || 401).json({ error: err?.message || 'Unauthorized' })
  }
}
