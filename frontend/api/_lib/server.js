import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import nodemailer from 'nodemailer'

export function getCanonicalAppUrl() {
  const raw = (process.env.VITE_APP_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '')
  return raw || 'https://buyzen-eight.vercel.app'
}

export function getAllowedOrigins() {
  const appUrl = getCanonicalAppUrl()
  const origins = new Set([
    appUrl,
    'http://127.0.0.1:5173',
    'http://localhost:5173',
    'http://127.0.0.1:5174',
    'http://localhost:5174',
  ])
  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`)
  }
  return origins
}

export function applyStrictCors(req, res) {
  const origin = req.headers.origin
  const allowed = getAllowedOrigins()
  if (origin) {
    if (!allowed.has(origin)) {
      res.status(403).json({ error: 'Origin not allowed.' })
      return false
    }
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return false
  }
  return true
}

export function getSupabaseAdmin() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim()
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!url || !serviceKey) {
    return null
  }
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export function getRazorpayConfig() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID || '').trim()
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim()
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim()
  const mode = keyId.startsWith('rzp_live_') ? 'live' : 'test'
  return { keyId, keySecret, webhookSecret, mode }
}

export function verifyCheckoutSignature(orderId, paymentId, signature, keySecret) {
  if (!orderId || !paymentId || !signature || !keySecret) return false
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(String(signature), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function verifyWebhookSignature(rawBodyBuffer, signature, webhookSecret) {
  if (!rawBodyBuffer || !signature || !webhookSecret) return false
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBodyBuffer)
    .digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(String(signature), 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export async function readRawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8')
  const chunks = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk)
  }
  return Buffer.concat(chunks)
}

export function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body || '{}')
  }
  return {}
}

export async function requireAuthenticatedUser(req, supabaseAdmin) {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    const err = new Error('Authentication required (missing Bearer token).')
    err.status = 401
    throw err
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data?.user) {
    const err = new Error('Invalid or expired session token.')
    err.status = 401
    throw err
  }
  return data.user
}

export async function requireAuthorizedStaff(req, supabaseAdmin, allowedPermissions = []) {
  const user = await requireAuthenticatedUser(req, supabaseAdmin)
  const [{ data: staff }, { data: profile }] = await Promise.all([
    supabaseAdmin
      .from('staff_members')
      .select('user_id, role_code, is_active')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabaseAdmin
      .from('user_profiles')
      .select('account_status')
      .eq('id', user.id)
      .maybeSingle(),
  ])

  if (!staff?.is_active || profile?.account_status !== 'active') {
    const err = new Error('Forbidden: active staff account required.')
    err.status = 403
    throw err
  }

  if (staff.role_code === 'super_admin' || allowedPermissions.length === 0) {
    return { user, staff }
  }

  const [{ data: rolePerms }, { data: overrides }] = await Promise.all([
    supabaseAdmin
      .from('role_permissions')
      .select('permission_code')
      .eq('role_code', staff.role_code),
    supabaseAdmin
      .from('staff_permission_overrides')
      .select('permission_code, effect')
      .eq('user_id', user.id),
  ])

  const effective = new Set((rolePerms || []).map((r) => r.permission_code))
  for (const ov of overrides || []) {
    if (ov.effect === 'grant') effective.add(ov.permission_code)
    if (ov.effect === 'deny') effective.delete(ov.permission_code)
  }

  const ok = allowedPermissions.some((p) => effective.has(p))
  if (!ok) {
    const err = new Error(`Forbidden: missing required permission (${allowedPermissions.join(' or ')}).`)
    err.status = 403
    throw err
  }

  return { user, staff }
}

export async function razorpayRequest(path, { method = 'GET', body = null, keyId, keySecret }) {
  const auth = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data?.error?.description || `Razorpay API error (${res.status})`)
    err.status = res.status
    err.razorpayError = data?.error || null
    throw err
  }
  return data
}

export function getSmtpConfig() {
  const user = (process.env.SMTP_USER || '').trim()
  // Strip spaces in case Google 16-char App Password was pasted with spaces ("abcd efgh ijkl mnop")
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim()
  const host = (process.env.SMTP_HOST || (user ? 'smtp.gmail.com' : '')).trim()
  const port = Number(process.env.SMTP_PORT || 465) || 465
  const secure = process.env.SMTP_SECURE
    ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
    : port === 465
  const fromEmail = (process.env.SMTP_FROM_EMAIL || process.env.EMAIL_FROM_ADDRESS || user).trim()
  return {
    configured: Boolean(host && user && pass),
    host,
    port,
    secure,
    user,
    pass,
    fromEmail,
  }
}

export async function dispatchTransactionalEmail(
  supabaseAdmin,
  { recipientEmail, eventType, orderId = null, invoiceId = null, subject, html, forceSend = false },
) {
  if (!recipientEmail) return { status: 'skipped_unconfigured' }

  const { data: biz } = await supabaseAdmin
    .from('business_settings')
    .select('email_provider, email_sender_name, email_sender_address, email_notifications_config')
    .eq('id', true)
    .maybeSingle()

  const cfg = biz?.email_notifications_config || {}
  if (!forceSend && cfg[eventType] === false) {
    return { status: 'disabled_by_setting' }
  }

  const smtp = getSmtpConfig()
  const resendKey = (process.env.RESEND_API_KEY || '').trim()
  const fromName = (biz?.email_sender_name || 'BUYZEN Store').trim()
  const preferredProvider = biz?.email_provider || 'unconfigured'

  // Choose active backend transport:
  // 1) Explicit preference in Admin settings ('smtp' or 'resend') if credentials exist
  // 2) Automatic fallback to whichever server credential is configured (SMTP first, then Resend)
  let transport = null
  if (preferredProvider === 'smtp' && smtp.configured) {
    transport = 'smtp'
  } else if (preferredProvider === 'resend' && resendKey) {
    transport = 'resend'
  } else if (smtp.configured) {
    transport = 'smtp'
  } else if (resendKey) {
    transport = 'resend'
  }

  const validLogEvents = new Set([
    'order_confirmation',
    'payment_confirmation',
    'refund_notification',
    'invoice_notification',
  ])
  const logEventType = validLogEvents.has(eventType) ? eventType : 'order_confirmation'

  if (!transport) {
    await supabaseAdmin.from('email_notification_logs').insert({
      recipient_email: recipientEmail,
      event_type: logEventType,
      order_id: orderId,
      invoice_id: invoiceId,
      provider: 'log_only',
      status: 'skipped_unconfigured',
      error_message: 'Neither Google/Custom SMTP (SMTP_USER + SMTP_PASS) nor RESEND_API_KEY is configured on backend.',
    })
    return { status: 'skipped_unconfigured', error: 'No backend email credentials configured.' }
  }

  if (transport === 'smtp') {
    const isGmail = smtp.host.toLowerCase().includes('gmail.com')
    // Gmail requires the authenticated SMTP_USER as the envelope/From sender
    const configuredSender = (biz?.email_sender_address || smtp.fromEmail || '').trim()
    const fromAddr = isGmail ? smtp.user : (configuredSender || smtp.user)
    const replyTo = configuredSender && configuredSender.toLowerCase() !== fromAddr.toLowerCase() ? configuredSender : undefined
    try {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port,
        secure: smtp.secure,
        auth: {
          user: smtp.user,
          pass: smtp.pass,
        },
      })
      const info = await transporter.sendMail({
        from: `"${fromName.replace(/"/g, '')}" <${fromAddr}>`,
        ...(replyTo ? { replyTo } : {}),
        to: recipientEmail,
        subject,
        html,
      })
      await supabaseAdmin.from('email_notification_logs').insert({
        recipient_email: recipientEmail,
        event_type: logEventType,
        order_id: orderId,
        invoice_id: invoiceId,
        provider: 'smtp',
        status: 'sent',
        provider_message_id: info?.messageId || null,
        error_message: null,
      })
      return { status: 'sent', provider: 'smtp', id: info?.messageId || null }
    } catch (err) {
      const msg = err?.message || 'SMTP email dispatch failed'
      await supabaseAdmin.from('email_notification_logs').insert({
        recipient_email: recipientEmail,
        event_type: logEventType,
        order_id: orderId,
        invoice_id: invoiceId,
        provider: 'smtp',
        status: 'failed',
        error_message: msg,
      })
      return { status: 'failed', provider: 'smtp', error: msg }
    }
  }

  const fromAddr = biz?.email_sender_address || process.env.EMAIL_FROM_ADDRESS || 'onboarding@resend.dev'
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromAddr}>`,
        to: [recipientEmail],
        subject,
        html,
      }),
    })
    const payload = await r.json().catch(() => ({}))
    const sent = r.ok
    await supabaseAdmin.from('email_notification_logs').insert({
      recipient_email: recipientEmail,
      event_type: logEventType,
      order_id: orderId,
      invoice_id: invoiceId,
      provider: 'resend',
      status: sent ? 'sent' : 'failed',
      provider_message_id: payload?.id || null,
      error_message: sent ? null : payload?.message || `HTTP ${r.status}`,
    })
    return { status: sent ? 'sent' : 'failed', provider: 'resend', id: payload?.id || null, error: sent ? null : payload?.message || `HTTP ${r.status}` }
  } catch (err) {
    const msg = err?.message || 'Email dispatch failed'
    await supabaseAdmin.from('email_notification_logs').insert({
      recipient_email: recipientEmail,
      event_type: logEventType,
      order_id: orderId,
      invoice_id: invoiceId,
      provider: 'resend',
      status: 'failed',
      error_message: msg,
    })
    return { status: 'failed', provider: 'resend', error: msg }
  }
}
