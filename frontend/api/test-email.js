import {
  applyStrictCors,
  dispatchTransactionalEmail,
  getCanonicalAppUrl,
  getSupabaseAdmin,
  parseJsonBody,
  requireAuthorizedStaff,
} from './_lib/server.js'

/**
 * POST /api/test-email
 * Admin-only diagnostic endpoint to send a live test email using the configured
 * Google/Custom SMTP (Nodemailer) or Resend backend credentials.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) {
    return res.status(503).json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured on the server.' })
  }

  try {
    const { user } = await requireAuthorizedStaff(req, supabaseAdmin, ['settings.write', 'settings.read'])
    const body = parseJsonBody(req)
    const recipientEmail = String(body.recipientEmail || user.email || '').trim()

    if (!recipientEmail || !recipientEmail.includes('@')) {
      return res.status(400).json({ error: 'Provide a valid recipient email address.' })
    }

    const appUrl = getCanonicalAppUrl()
    const result = await dispatchTransactionalEmail(supabaseAdmin, {
      recipientEmail,
      eventType: 'smtp_test',
      subject: 'BUYZEN SMTP Email Verification — Test Successful',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="margin: 0 0 12px; color: #0f172a;">BUYZEN Transactional Email Test</h2>
          <p style="color: #334155; line-height: 1.6;">
            Your BUYZEN email server configuration is working properly. Order confirmations, Razorpay payment receipts,
            invoices, and refund notifications will be delivered through this channel.
          </p>
          <p style="margin-top: 16px;">
            <a href="${appUrl}" style="display: inline-block; padding: 10px 18px; background: #0284c7; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold;">
              Open BUYZEN Storefront
            </a>
          </p>
          <p style="margin-top: 20px; font-size: 12px; color: #64748b;">
            Sent at ${new Date().toISOString()} from ${appUrl}
          </p>
        </div>
      `,
      forceSend: true,
    })

    if (result.status !== 'sent') {
      return res.status(502).json({
        ok: false,
        status: result.status,
        provider: result.provider || 'unconfigured',
        error: result.error || 'Could not send test email. Verify SMTP_USER, SMTP_PASS, and SMTP_HOST on Vercel.',
      })
    }

    return res.status(200).json({
      ok: true,
      status: 'sent',
      provider: result.provider,
      messageId: result.id || null,
      recipientEmail,
    })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Test email request failed.' })
  }
}
