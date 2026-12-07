import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  CreditCard,
  FileText,
  Globe,
  Mail,
  ReceiptIndianRupee,
  Save,
  Send,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorState, PageHeader, Skeleton } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { getCanonicalAppUrl, validateAppUrl } from '../../lib/appUrls'
import { logAdminActivity } from '../../lib/formatters'
import { INDIAN_STATES, SUPPORTED_GST_SLABS } from '../../lib/gstEngine'
import { fetchBackendConfigStatus, getRazorpayKeyId } from '../../lib/razorpayService'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

const RAZORPAY_METHOD_OPTIONS = [
  { id: 'upi', label: 'UPI / QR' },
  { id: 'card', label: 'Credit & Debit Cards' },
  { id: 'netbanking', label: 'Netbanking' },
  { id: 'wallet', label: 'Wallets' },
  { id: 'emi', label: 'EMI' },
  { id: 'paylater', label: 'Pay Later' },
]

export function SettingsPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('settings.write')

  const [section, setSection] = useState('profile') // profile | payment | tax | invoice | shipping | regional | email
  const [form, setForm] = useState(null)
  const [backendStatus, setBackendStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [testEmailTo, setTestEmailTo] = useState('')
  const [sendingTestEmail, setSendingTestEmail] = useState(false)

  const loadSettings = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [bizRes, statusRes] = await Promise.all([
        supabase.from('business_settings').select('*').eq('id', true).single(),
        fetchBackendConfigStatus(),
      ])
      if (bizRes.error) throw bizRes.error
      const data = bizRes.data
      const emailCfg = data.email_notifications_config || {}
      setBackendStatus(statusRes)
      setForm({
        // A. Business Profile
        store_name: data.store_name || 'BUYZEN',
        tagline: data.tagline || '',
        logo_url: data.logo_url || '',
        support_email: data.support_email || '',
        support_phone: data.support_phone || '',
        business_address: data.business_address || '',
        legal_business_name: data.legal_business_name || '',
        registered_state: data.registered_state || '',
        state_code: data.state_code || '',
        is_gst_registered: Boolean(data.is_gst_registered),
        gstin: data.gstin || '',
        // B. Payment Settings
        razorpay_enabled: data.razorpay_enabled !== false,
        razorpay_mode: data.razorpay_mode || 'test',
        cod_enabled: Boolean(data.cod_enabled),
        enabled_payment_methods: Array.isArray(data.enabled_payment_methods)
          ? data.enabled_payment_methods
          : ['upi', 'card', 'netbanking', 'wallet', 'emi', 'paylater'],
        // C. Tax Settings
        tax_pricing_mode: data.tax_pricing_mode || 'unconfigured',
        shipping_tax_enabled: Boolean(data.shipping_tax_enabled),
        shipping_tax_rate: String(data.shipping_tax_rate ?? 0),
        tax_rounding_mode: data.tax_rounding_mode || 'half_up',
        // D. Invoice Settings
        invoice_prefix: data.invoice_prefix || 'BZ-2026-',
        invoice_generation_policy: data.invoice_generation_policy || 'on_payment_verified',
        cod_invoice_policy: data.cod_invoice_policy || 'on_delivery',
        invoice_footer_note: data.invoice_footer_note || '',
        // F. Regional Settings
        country_code: data.country_code || 'IN',
        currency_code: data.currency_code || 'INR',
        currency_symbol: data.currency_symbol || '₹',
        timezone: data.timezone || 'Asia/Kolkata',
        date_format: data.date_format || 'DD MMM YYYY',
        default_language: data.default_language || 'en',
        enable_hi: (data.enabled_languages || []).includes('hi'),
        // G. Email Settings
        email_provider: data.email_provider || 'unconfigured',
        email_sender_name: data.email_sender_name || 'BUYZEN Store',
        email_sender_address: data.email_sender_address || '',
        email_order_confirmation: emailCfg.order_confirmation !== false,
        email_payment_confirmation: emailCfg.payment_confirmation !== false,
        email_refund_notification: emailCfg.refund_notification !== false,
        email_invoice_notification: emailCfg.invoice_notification !== false,
      })
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load business settings.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const toggleMethod = (id, checked) => {
    setForm((prev) => {
      const set = new Set(prev.enabled_payment_methods || [])
      if (checked) set.add(id)
      else set.delete(id)
      return { ...prev, enabled_payment_methods: Array.from(set) }
    })
  }

  const handleStateSelect = (code) => {
    const st = INDIAN_STATES.find((s) => s.code === code)
    setForm((p) => ({
      ...p,
      state_code: code,
      registered_state: st ? st.name : '',
    }))
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanGstin = form.gstin.trim().toUpperCase()
    if (cleanGstin && cleanGstin.length !== 15) {
      toast.error('GSTIN must be exactly 15 characters when provided.')
      return
    }
    if (form.is_gst_registered && (!cleanGstin || !form.legal_business_name.trim() || !form.state_code)) {
      toast.error('Enabling GST registration requires Legal Business Name, Registered State, and a 15-character GSTIN.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        store_name: form.store_name.trim() || 'BUYZEN',
        tagline: form.tagline.trim(),
        logo_url: form.logo_url.trim() || null,
        support_email: form.support_email.trim() || null,
        support_phone: form.support_phone.trim() || null,
        business_address: form.business_address.trim() || null,
        legal_business_name: form.legal_business_name.trim() || null,
        registered_state: form.registered_state.trim() || null,
        state_code: form.state_code.trim() || null,
        is_gst_registered: Boolean(form.is_gst_registered),
        gstin: cleanGstin || null,
        razorpay_enabled: Boolean(form.razorpay_enabled),
        razorpay_mode: form.razorpay_mode,
        cod_enabled: Boolean(form.cod_enabled),
        enabled_payment_methods: form.enabled_payment_methods,
        tax_pricing_mode: form.tax_pricing_mode,
        shipping_tax_enabled: Boolean(form.shipping_tax_enabled),
        shipping_tax_rate: Number(form.shipping_tax_rate || 0),
        tax_rounding_mode: form.tax_rounding_mode,
        invoice_prefix: form.invoice_prefix.trim() || 'BZ-2026-',
        invoice_generation_policy: form.invoice_generation_policy,
        cod_invoice_policy: form.cod_invoice_policy,
        invoice_footer_note: form.invoice_footer_note.trim() || null,
        country_code: form.country_code || 'IN',
        currency_code: form.currency_code.trim().toUpperCase() || 'INR',
        currency_symbol: form.currency_symbol.trim() || '₹',
        timezone: form.timezone || 'Asia/Kolkata',
        date_format: form.date_format || 'DD MMM YYYY',
        default_language: form.default_language,
        enabled_languages: form.enable_hi ? ['en', 'hi'] : ['en'],
        email_provider: form.email_provider,
        email_sender_name: form.email_sender_name.trim() || 'BUYZEN Store',
        email_sender_address: form.email_sender_address.trim() || null,
        email_notifications_config: {
          order_confirmation: Boolean(form.email_order_confirmation),
          payment_confirmation: Boolean(form.email_payment_confirmation),
          refund_notification: Boolean(form.email_refund_notification),
          invoice_notification: Boolean(form.email_invoice_notification),
        },
        updated_by: user?.id || null,
      }

      const { error: err } = await supabase
        .from('business_settings')
        .update(payload)
        .eq('id', true)
      if (err) throw err
      await logAdminActivity('business_settings.updated', 'business_settings', 'singleton', null, {
        section,
        is_gst_registered: payload.is_gst_registered,
        razorpay_mode: payload.razorpay_mode,
        cod_enabled: payload.cod_enabled,
      })
      toast.success('Business settings saved.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save business settings. Ensure Phase 4 SQL migration has been run.'))
    } finally {
      setSaving(false)
    }
  }

  const handleSendTestEmail = async () => {
    const recipient = (testEmailTo || user?.email || form?.support_email || '').trim()
    if (!recipient || !recipient.includes('@')) {
      toast.error('Enter a valid recipient email address for the test email.')
      return
    }
    setSendingTestEmail(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData?.session?.access_token
      if (!token) throw new Error('Session expired. Please sign in again.')
      const res = await fetch('/api/test-email', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ recipientEmail: recipient }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Test email failed.')
      toast.success(`Test email sent via ${String(data.provider || 'smtp').toUpperCase()} to ${recipient}.`)
    } catch (err) {
      toast.error(err?.message || 'Could not send test email.')
    } finally {
      setSendingTestEmail(false)
    }
  }

  const appUrlCheck = validateAppUrl(getCanonicalAppUrl(), { isProduction: Boolean(import.meta.env.PROD) })
  const publicRzpKeySet = Boolean(getRazorpayKeyId())

  const tabs = [
    { id: 'profile', label: 'A. Business Profile', icon: Building2 },
    { id: 'payment', label: 'B. Payments', icon: CreditCard },
    { id: 'tax', label: 'C. Tax / GST', icon: ReceiptIndianRupee },
    { id: 'invoice', label: 'D. Invoices', icon: FileText },
    { id: 'shipping', label: 'E. Shipping', icon: Truck },
    { id: 'regional', label: 'F. Regional', icon: Globe },
    { id: 'email', label: 'G. Email', icon: Mail },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Business & Production Settings"
        subtitle="Manage BUYZEN legal profile, Razorpay gateway status, GST rules, sequential invoicing, regional defaults, and email configuration. Secrets are never exposed to the browser."
      />

      {error && <ErrorState description={error} onRetry={loadSettings} />}

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon
          return (
            <Button
              key={t.id}
              type="button"
              variant={section === t.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setSection(t.id)}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </Button>
          )
        })}
      </div>

      {loading || !form ? (
        <Card className="p-6">
          <Skeleton className="h-80 w-full" />
        </Card>
      ) : (
        <Card className="max-w-4xl p-6">
          <form onSubmit={handleSave} className="space-y-6">
            {section === 'profile' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">A. Business Profile &amp; Registration</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Store Name" htmlFor="set-name" required>
                    <Input id="set-name" disabled={!canWrite} value={form.store_name} onChange={(e) => setForm((p) => ({ ...p, store_name: e.target.value }))} required />
                  </Field>
                  <Field label="Registered Legal Business Name" htmlFor="set-legal">
                    <Input id="set-legal" disabled={!canWrite} value={form.legal_business_name} onChange={(e) => setForm((p) => ({ ...p, legal_business_name: e.target.value }))} />
                  </Field>
                  <Field label="Contact Email" htmlFor="set-email">
                    <Input id="set-email" type="email" disabled={!canWrite} value={form.support_email} onChange={(e) => setForm((p) => ({ ...p, support_email: e.target.value }))} />
                  </Field>
                  <Field label="Contact Phone" htmlFor="set-phone">
                    <Input id="set-phone" disabled={!canWrite} value={form.support_phone} onChange={(e) => setForm((p) => ({ ...p, support_phone: e.target.value }))} />
                  </Field>
                  <Field label="Registered State (India)" htmlFor="set-state">
                    <Select id="set-state" disabled={!canWrite} value={form.state_code} onChange={(e) => handleStateSelect(e.target.value)}>
                      <option value="">Select Registered State…</option>
                      {INDIAN_STATES.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="GST State Code (Auto-filled)" htmlFor="set-scode">
                    <Input id="set-scode" disabled value={form.state_code || 'Not set'} />
                  </Field>
                </div>
                <Field label="Registered Business Address" htmlFor="set-addr">
                  <Textarea id="set-addr" rows={2} disabled={!canWrite} value={form.business_address} onChange={(e) => setForm((p) => ({ ...p, business_address: e.target.value }))} />
                </Field>
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 space-y-3">
                  <Checkbox
                    id="set-gst-reg"
                    label="Business is officially GST registered (check only after verifying registration with a tax professional)"
                    checked={form.is_gst_registered}
                    disabled={!canWrite}
                    onChange={(v) => setForm((p) => ({ ...p, is_gst_registered: v }))}
                  />
                  <Field label="Verified 15-Character GSTIN (Only if GST Registered)" htmlFor="set-gstin">
                    <Input
                      id="set-gstin"
                      maxLength={15}
                      disabled={!canWrite || !form.is_gst_registered}
                      value={form.gstin}
                      onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                      placeholder="Leave blank if not GST registered"
                    />
                  </Field>
                </div>
              </div>
            )}

            {section === 'payment' && (
              <div className="space-y-5">
                <h2 className="text-sm font-bold">B. Payment Gateway Settings (Razorpay + COD)</h2>
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-4 text-xs space-y-2">
                  <p className="flex items-center gap-1.5 font-bold text-[var(--color-text-primary)]">
                    <ShieldCheck className="h-4 w-4 text-[var(--color-brand-primary)]" />
                    Backend Secret Readiness (Values Redacted — Never Sent to Browser)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={publicRzpKeySet ? 'success' : 'danger'}>VITE_RAZORPAY_KEY_ID: {publicRzpKeySet ? 'Configured' : 'Missing'}</Badge>
                    <Badge tone={backendStatus?.hasRazorpayKeySecret ? 'success' : 'warning'}>
                      RAZORPAY_KEY_SECRET: {backendStatus?.hasRazorpayKeySecret ? 'Configured' : 'Not Set on Server'}
                    </Badge>
                    <Badge tone={backendStatus?.hasRazorpayWebhookSecret ? 'success' : 'warning'}>
                      RAZORPAY_WEBHOOK_SECRET: {backendStatus?.hasRazorpayWebhookSecret ? 'Configured' : 'Not Set on Server'}
                    </Badge>
                    <Badge tone={backendStatus?.hasSupabaseServiceRole ? 'success' : 'warning'}>
                      SUPABASE_SERVICE_ROLE_KEY: {backendStatus?.hasSupabaseServiceRole ? 'Configured' : 'Not Set on Server'}
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    Webhook Endpoint: {backendStatus?.webhookEndpointUrl || `${getCanonicalAppUrl()}/api/razorpay-webhook`}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Checkbox
                    id="set-rzp-en"
                    label="Enable Razorpay Online Payments"
                    checked={form.razorpay_enabled}
                    disabled={!canWrite}
                    onChange={(v) => setForm((p) => ({ ...p, razorpay_enabled: v }))}
                  />
                  <Field label="Razorpay Mode Indicator" htmlFor="set-rzp-mode">
                    <Select id="set-rzp-mode" disabled={!canWrite} value={form.razorpay_mode} onChange={(e) => setForm((p) => ({ ...p, razorpay_mode: e.target.value }))}>
                      <option value="test">Test Mode (Recommended until verified)</option>
                      <option value="live">Live Mode (Requires live keys + approval)</option>
                    </Select>
                  </Field>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-[var(--color-text-secondary)]">
                    Enabled Razorpay Payment Methods (actual availability depends on Razorpay account activation)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {RAZORPAY_METHOD_OPTIONS.map((m) => (
                      <Checkbox
                        key={m.id}
                        id={`pm-${m.id}`}
                        label={m.label}
                        disabled={!canWrite}
                        checked={(form.enabled_payment_methods || []).includes(m.id)}
                        onChange={(c) => toggleMethod(m.id, c)}
                      />
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4">
                  <Checkbox
                    id="set-cod-en"
                    label="Enable Cash on Delivery (COD) — Disabled by default; marks orders unpaid until doorstep collection"
                    checked={form.cod_enabled}
                    disabled={!canWrite}
                    onChange={(v) => setForm((p) => ({ ...p, cod_enabled: v }))}
                  />
                </div>
              </div>
            )}

            {section === 'tax' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold">C. GST &amp; Tax Calculation Policy</h2>
                  <Link to="/admin/taxes">
                    <Button type="button" variant="secondary" size="sm">Manage GST Slabs &amp; HSN →</Button>
                  </Link>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Tax Pricing Mode" htmlFor="set-tax-mode">
                    <Select id="set-tax-mode" disabled={!canWrite} value={form.tax_pricing_mode} onChange={(e) => setForm((p) => ({ ...p, tax_pricing_mode: e.target.value }))}>
                      <option value="unconfigured">Unconfigured (No GST applied)</option>
                      <option value="tax_inclusive">GST Inclusive (Derive taxable value from MRP/price)</option>
                      <option value="tax_exclusive">GST Exclusive (Add GST on top of price)</option>
                    </Select>
                  </Field>
                  <Field label="Rounding Rule" htmlFor="set-round">
                    <Select id="set-round" disabled={!canWrite} value={form.tax_rounding_mode} onChange={(e) => setForm((p) => ({ ...p, tax_rounding_mode: e.target.value }))}>
                      <option value="half_up">Standard Half-Up (2 decimals)</option>
                      <option value="floor">Round Down (Floor)</option>
                      <option value="ceil">Round Up (Ceil)</option>
                    </Select>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Checkbox
                    id="set-ship-tax"
                    label="Apply GST to Shipping Charges (only when GST registered)"
                    checked={form.shipping_tax_enabled}
                    disabled={!canWrite}
                    onChange={(v) => setForm((p) => ({ ...p, shipping_tax_enabled: v }))}
                  />
                  <Field label="Shipping GST Rate (%)" htmlFor="set-ship-tax-rate">
                    <Select id="set-ship-tax-rate" disabled={!canWrite || !form.shipping_tax_enabled} value={form.shipping_tax_rate} onChange={(e) => setForm((p) => ({ ...p, shipping_tax_rate: e.target.value }))}>
                      {SUPPORTED_GST_SLABS.map((r) => (
                        <option key={r} value={String(r)}>{r}%</option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </div>
            )}

            {section === 'invoice' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">D. Invoice Numbering &amp; Policy</h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Invoice Prefix" htmlFor="set-inv" hint="Never reused once issued">
                    <Input id="set-inv" disabled={!canWrite} value={form.invoice_prefix} onChange={(e) => setForm((p) => ({ ...p, invoice_prefix: e.target.value }))} placeholder="BZ-2026-" />
                  </Field>
                  <Field label="Prepaid Invoice Policy" htmlFor="set-inv-pol">
                    <Select id="set-inv-pol" disabled={!canWrite} value={form.invoice_generation_policy} onChange={(e) => setForm((p) => ({ ...p, invoice_generation_policy: e.target.value }))}>
                      <option value="on_payment_verified">Auto-issue on verified payment</option>
                      <option value="on_order_confirmed">Issue on order confirmation</option>
                      <option value="manual">Manual admin issuance</option>
                    </Select>
                  </Field>
                  <Field label="COD Invoice Policy" htmlFor="set-cod-pol">
                    <Select id="set-cod-pol" disabled={!canWrite} value={form.cod_invoice_policy} onChange={(e) => setForm((p) => ({ ...p, cod_invoice_policy: e.target.value }))}>
                      <option value="on_delivery">Issue upon delivery</option>
                      <option value="on_order_confirmed">Issue on confirmation</option>
                      <option value="manual">Manual issuance</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Invoice / Receipt Footer Note" htmlFor="set-footer">
                  <Textarea id="set-footer" rows={2} disabled={!canWrite} value={form.invoice_footer_note} onChange={(e) => setForm((p) => ({ ...p, invoice_footer_note: e.target.value }))} />
                </Field>
              </div>
            )}

            {section === 'shipping' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">E. Shipping &amp; Delivery Configuration</h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Shipping charges, free-shipping thresholds, custom shipping methods, and PIN code availability rules are managed in the dedicated Shipping module.
                </p>
                <Link to="/admin/shipping">
                  <Button type="button" variant="primary" size="sm">
                    <Truck className="h-4 w-4" />
                    Open Shipping &amp; Delivery Settings →
                  </Button>
                </Link>
              </div>
            )}

            {section === 'regional' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">F. Regional, Currency &amp; Production URL</h2>
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 text-xs">
                  <p className="font-bold">Canonical Public URL (`VITE_APP_URL`)</p>
                  <p className="mt-0.5 font-mono">{appUrlCheck.url || 'Not configured'}</p>
                  <Badge tone={appUrlCheck.valid ? 'success' : 'warning'} className="mt-1">
                    {appUrlCheck.valid ? 'Valid Canonical URL' : appUrlCheck.reason}
                  </Badge>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Country" htmlFor="set-cntry">
                    <Input id="set-cntry" disabled value="India (IN)" />
                  </Field>
                  <Field label="Currency" htmlFor="set-curr">
                    <Input id="set-curr" disabled value={`${form.currency_code} (${form.currency_symbol})`} />
                  </Field>
                  <Field label="Timezone" htmlFor="set-tz">
                    <Input id="set-tz" disabled={!canWrite} value={form.timezone} onChange={(e) => setForm((p) => ({ ...p, timezone: e.target.value }))} />
                  </Field>
                  <Field label="Date Format" htmlFor="set-df">
                    <Input id="set-df" disabled={!canWrite} value={form.date_format} onChange={(e) => setForm((p) => ({ ...p, date_format: e.target.value }))} />
                  </Field>
                  <Field label="Default Language" htmlFor="set-lang">
                    <Select id="set-lang" disabled={!canWrite} value={form.default_language} onChange={(e) => setForm((p) => ({ ...p, default_language: e.target.value }))}>
                      <option value="en">English (en)</option>
                      <option value="hi">Hindi (hi)</option>
                    </Select>
                  </Field>
                </div>
                <Checkbox
                  id="set-hi"
                  label="Enable Hindi (हिंदी) language support alongside English"
                  checked={form.enable_hi}
                  disabled={!canWrite}
                  onChange={(v) => setForm((p) => ({ ...p, enable_hi: v }))}
                />
              </div>
            )}

            {section === 'email' && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold">G. Transactional Email Settings (Google SMTP / Resend)</h2>
                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--color-surface-subtle)] p-3 text-xs">
                  <Badge tone={backendStatus?.hasSmtpConfig ? 'success' : 'warning'}>
                    SMTP ({backendStatus?.smtpHost || 'smtp.gmail.com'}): {backendStatus?.hasSmtpConfig ? 'Configured' : 'Not Set on Server'}
                  </Badge>
                  <Badge tone={backendStatus?.hasResendApiKey ? 'success' : 'neutral'}>
                    RESEND_API_KEY: {backendStatus?.hasResendApiKey ? 'Configured' : 'Optional / Not Set'}
                  </Badge>
                  <span className="text-[var(--color-text-muted)]">Google App Passwords &amp; API keys are stored strictly in Vercel server env vars.</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Provider Mode" htmlFor="set-em-prov">
                    <Select id="set-em-prov" disabled={!canWrite} value={form.email_provider} onChange={(e) => setForm((p) => ({ ...p, email_provider: e.target.value }))}>
                      <option value="smtp">Google / Custom SMTP (Nodemailer)</option>
                      <option value="resend">Resend API (Server Key)</option>
                      <option value="supabase_auth_only">Supabase Auth Emails Only</option>
                      <option value="unconfigured">Unconfigured (Log-Only)</option>
                    </Select>
                  </Field>
                  <Field label="Sender Name" htmlFor="set-em-name">
                    <Input id="set-em-name" disabled={!canWrite} value={form.email_sender_name} onChange={(e) => setForm((p) => ({ ...p, email_sender_name: e.target.value }))} />
                  </Field>
                  <Field label="Sender Email (Gmail Address)" htmlFor="set-em-addr">
                    <Input id="set-em-addr" type="email" disabled={!canWrite} value={form.email_sender_address} onChange={(e) => setForm((p) => ({ ...p, email_sender_address: e.target.value }))} placeholder="yourstore@gmail.com" />
                  </Field>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Checkbox id="em-ord" label="Order Confirmation Emails" disabled={!canWrite} checked={form.email_order_confirmation} onChange={(v) => setForm((p) => ({ ...p, email_order_confirmation: v }))} />
                  <Checkbox id="em-pay" label="Payment Verification Emails" disabled={!canWrite} checked={form.email_payment_confirmation} onChange={(v) => setForm((p) => ({ ...p, email_payment_confirmation: v }))} />
                  <Checkbox id="em-ref" label="Refund Notification Emails" disabled={!canWrite} checked={form.email_refund_notification} onChange={(v) => setForm((p) => ({ ...p, email_refund_notification: v }))} />
                  <Checkbox id="em-inv" label="Invoice Issued Emails" disabled={!canWrite} checked={form.email_invoice_notification} onChange={(v) => setForm((p) => ({ ...p, email_invoice_notification: v }))} />
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/60 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">Verify Live SMTP Delivery</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      type="email"
                      value={testEmailTo}
                      onChange={(e) => setTestEmailTo(e.target.value)}
                      placeholder={user?.email || 'recipient@gmail.com'}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      loading={sendingTestEmail}
                      onClick={handleSendTestEmail}
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Send Test Email
                    </Button>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Uses server-side <code className="font-mono">SMTP_HOST</code>, <code className="font-mono">SMTP_PORT</code>, <code className="font-mono">SMTP_USER</code>, and <code className="font-mono">SMTP_PASS</code> (16-char Google App Password) from Vercel.
                  </p>
                </div>
              </div>
            )}

            {canWrite && section !== 'shipping' && (
              <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
                <Button type="submit" variant="primary" loading={saving}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Business Settings
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}
    </div>
  )
}
