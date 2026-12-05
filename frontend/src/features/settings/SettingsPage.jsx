import { useCallback, useEffect, useState } from 'react'
import { Save } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorState, PageHeader, Skeleton } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function SettingsPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canWrite = hasPermission('settings.write')

  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const loadSettings = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await supabase
        .from('business_settings')
        .select('*')
        .eq('id', true)
        .single()
      if (err) throw err
      setForm({
        store_name: data.store_name || 'BUYZEN',
        tagline: data.tagline || '',
        logo_url: data.logo_url || '',
        support_email: data.support_email || '',
        support_phone: data.support_phone || '',
        business_address: data.business_address || '',
        currency_code: data.currency_code || 'INR',
        currency_symbol: data.currency_symbol || '₹',
        default_language: data.default_language || 'en',
        enable_hi: (data.enabled_languages || []).includes('hi'),
        legal_business_name: data.legal_business_name || '',
        is_gst_registered: Boolean(data.is_gst_registered),
        gstin: data.gstin || '',
        state_code: data.state_code || '',
        tax_pricing_mode: data.tax_pricing_mode || 'unconfigured',
        invoice_prefix: data.invoice_prefix || '',
        invoice_footer_note: data.invoice_footer_note || '',
      })
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load website settings.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const handleSave = async (e) => {
    e.preventDefault()
    const cleanGstin = form.gstin.trim().toUpperCase()
    if (cleanGstin && cleanGstin.length !== 15) {
      toast.error('GSTIN must be exactly 15 characters when provided.')
      return
    }
    if (form.is_gst_registered && !cleanGstin) {
      toast.error('Please enter your verified 15-character GSTIN or uncheck GST Registered.')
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
        currency_code: form.currency_code.trim().toUpperCase() || 'INR',
        currency_symbol: form.currency_symbol.trim() || '₹',
        default_language: form.default_language,
        enabled_languages: form.enable_hi ? ['en', 'hi'] : ['en'],
        legal_business_name: form.legal_business_name.trim() || null,
        is_gst_registered: Boolean(form.is_gst_registered),
        gstin: cleanGstin || null,
        state_code: form.state_code.trim() || null,
        tax_pricing_mode: form.tax_pricing_mode,
        invoice_prefix: form.invoice_prefix.trim() || null,
        invoice_footer_note: form.invoice_footer_note.trim() || null,
        updated_by: user?.id || null,
      }

      const { error: err } = await supabase
        .from('business_settings')
        .update(payload)
        .eq('id', true)
      if (err) throw err
      await logAdminActivity('business_settings.updated', 'business_settings', 'singleton', null, payload)
      toast.success('Website & business settings updated.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save website settings.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Website & Business Settings"
        subtitle="Typed store identity, language, contact details, and optional verified tax/invoice settings."
      />

      {error && <ErrorState description={error} onRetry={loadSettings} />}

      {loading || !form ? (
        <Card className="p-6">
          <Skeleton className="h-80 w-full" />
        </Card>
      ) : (
        <Card className="max-w-3xl p-6">
          <form onSubmit={handleSave} className="space-y-6">
            <div>
              <h2 className="mb-3 text-sm font-bold text-[var(--color-text-primary)]">
                Store Identity &amp; Localization
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Store Name" htmlFor="set-name" required>
                  <Input
                    id="set-name"
                    disabled={!canWrite}
                    value={form.store_name}
                    onChange={(e) => setForm((p) => ({ ...p, store_name: e.target.value }))}
                    required
                  />
                </Field>
                <Field label="Tagline" htmlFor="set-tag">
                  <Input
                    id="set-tag"
                    disabled={!canWrite}
                    value={form.tagline}
                    onChange={(e) => setForm((p) => ({ ...p, tagline: e.target.value }))}
                  />
                </Field>
                <Field label="Logo Reference Path / URL" htmlFor="set-logo">
                  <Input
                    id="set-logo"
                    disabled={!canWrite}
                    value={form.logo_url}
                    onChange={(e) => setForm((p) => ({ ...p, logo_url: e.target.value }))}
                  />
                </Field>
                <Field label="Default Language" htmlFor="set-lang">
                  <Select
                    id="set-lang"
                    disabled={!canWrite}
                    value={form.default_language}
                    onChange={(e) => setForm((p) => ({ ...p, default_language: e.target.value }))}
                  >
                    <option value="en">English (en)</option>
                    <option value="hi">Hindi (hi)</option>
                  </Select>
                </Field>
              </div>
              <div className="mt-3">
                <Checkbox
                  id="set-hi"
                  label="Enable Hindi (हिंदी) language support alongside English"
                  checked={form.enable_hi}
                  disabled={!canWrite}
                  onChange={(checked) => setForm((p) => ({ ...p, enable_hi: checked }))}
                />
              </div>
            </div>

            <div className="border-t border-[var(--color-border)] pt-5">
              <h2 className="mb-3 text-sm font-bold text-[var(--color-text-primary)]">
                Support Contact Details (Enter only real verified details)
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Support Email" htmlFor="set-email">
                  <Input
                    id="set-email"
                    type="email"
                    disabled={!canWrite}
                    value={form.support_email}
                    onChange={(e) => setForm((p) => ({ ...p, support_email: e.target.value }))}
                  />
                </Field>
                <Field label="Support Phone" htmlFor="set-phone">
                  <Input
                    id="set-phone"
                    disabled={!canWrite}
                    value={form.support_phone}
                    onChange={(e) => setForm((p) => ({ ...p, support_phone: e.target.value }))}
                  />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Business Address" htmlFor="set-addr">
                  <Textarea
                    id="set-addr"
                    rows={2}
                    disabled={!canWrite}
                    value={form.business_address}
                    onChange={(e) => setForm((p) => ({ ...p, business_address: e.target.value }))}
                  />
                </Field>
              </div>
            </div>

            <div className="border-t border-[var(--color-border)] pt-5">
              <h2 className="mb-3 text-sm font-bold text-[var(--color-text-primary)]">
                Tax Registration &amp; Invoice Placeholders
              </h2>
              <Checkbox
                id="set-gst-reg"
                label="Business is officially GST registered (check only after verifying registration)"
                checked={form.is_gst_registered}
                disabled={!canWrite}
                onChange={(checked) => setForm((p) => ({ ...p, is_gst_registered: checked }))}
              />
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Legal Business Name" htmlFor="set-legal">
                  <Input
                    id="set-legal"
                    disabled={!canWrite}
                    value={form.legal_business_name}
                    onChange={(e) => setForm((p) => ({ ...p, legal_business_name: e.target.value }))}
                  />
                </Field>
                <Field label="Verified GSTIN (15 chars)" htmlFor="set-gstin">
                  <Input
                    id="set-gstin"
                    maxLength={15}
                    disabled={!canWrite}
                    value={form.gstin}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))
                    }
                  />
                </Field>
                <Field label="Tax Pricing Mode" htmlFor="set-tax-mode">
                  <Select
                    id="set-tax-mode"
                    disabled={!canWrite}
                    value={form.tax_pricing_mode}
                    onChange={(e) => setForm((p) => ({ ...p, tax_pricing_mode: e.target.value }))}
                  >
                    <option value="unconfigured">Unconfigured</option>
                    <option value="tax_inclusive">Tax Inclusive</option>
                    <option value="tax_exclusive">Tax Exclusive</option>
                  </Select>
                </Field>
                <Field label="Invoice Prefix Placeholder" htmlFor="set-inv">
                  <Input
                    id="set-inv"
                    disabled={!canWrite}
                    value={form.invoice_prefix}
                    onChange={(e) => setForm((p) => ({ ...p, invoice_prefix: e.target.value }))}
                    placeholder="Optional (e.g. BZ-2627-)"
                  />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Receipt / Invoice Footer Note" htmlFor="set-footer">
                  <Textarea
                    id="set-footer"
                    rows={2}
                    disabled={!canWrite}
                    value={form.invoice_footer_note}
                    onChange={(e) => setForm((p) => ({ ...p, invoice_footer_note: e.target.value }))}
                  />
                </Field>
              </div>
            </div>

            {canWrite && (
              <div className="flex justify-end">
                <Button type="submit" variant="primary" loading={saving}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Website Settings
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}
    </div>
  )
}
