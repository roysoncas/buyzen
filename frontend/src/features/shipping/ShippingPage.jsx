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

export function ShippingPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canUpdate = hasPermission('shipping.update')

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
        .from('shipping_settings')
        .select('*')
        .eq('id', true)
        .single()
      if (err) throw err
      setForm({
        shipping_mode: data.shipping_mode || 'unconfigured',
        flat_rate_inr: data.flat_rate_inr == null ? '' : String(data.flat_rate_inr),
        free_shipping_threshold_inr:
          data.free_shipping_threshold_inr == null ? '' : String(data.free_shipping_threshold_inr),
        handling_days_min: data.handling_days_min == null ? '' : String(data.handling_days_min),
        handling_days_max: data.handling_days_max == null ? '' : String(data.handling_days_max),
        shipping_notes: data.shipping_notes || '',
        manual_tracking_instructions: data.manual_tracking_instructions || '',
        is_active: Boolean(data.is_active),
      })
    } catch (err) {
      setError(formatSupabaseError(err, 'Failed to load shipping settings.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const handleSave = async (e) => {
    e.preventDefault()
    const minDays = form.handling_days_min === '' ? null : Number(form.handling_days_min)
    const maxDays = form.handling_days_max === '' ? null : Number(form.handling_days_max)
    if (minDays !== null && maxDays !== null && maxDays < minDays) {
      toast.error('Maximum handling days cannot be less than minimum handling days.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        shipping_mode: form.shipping_mode,
        flat_rate_inr: form.flat_rate_inr === '' ? null : Number(form.flat_rate_inr),
        free_shipping_threshold_inr:
          form.free_shipping_threshold_inr === '' ? null : Number(form.free_shipping_threshold_inr),
        handling_days_min: minDays,
        handling_days_max: maxDays,
        shipping_notes: form.shipping_notes.trim() || null,
        manual_tracking_instructions: form.manual_tracking_instructions.trim() || null,
        is_active: Boolean(form.is_active),
        updated_by: user?.id || null,
      }

      const { error: err } = await supabase
        .from('shipping_settings')
        .update(payload)
        .eq('id', true)
      if (err) throw err
      await logAdminActivity('shipping_settings.updated', 'shipping_settings', 'singleton', null, payload)
      toast.success('Shipping settings saved.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save shipping settings.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Shipping Settings"
        subtitle="Configure delivery charges, handling time, and manual tracking workflow. Automatic courier / Shiprocket API integration is excluded from Phase 1."
      />

      {error && <ErrorState description={error} onRetry={loadSettings} />}

      {loading || !form ? (
        <Card className="p-6">
          <Skeleton className="h-64 w-full" />
        </Card>
      ) : (
        <Card className="max-w-3xl p-6">
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Shipping Charge Mode" htmlFor="ship-mode">
              <Select
                id="ship-mode"
                value={form.shipping_mode}
                disabled={!canUpdate}
                onChange={(e) => setForm((p) => ({ ...p, shipping_mode: e.target.value }))}
              >
                <option value="unconfigured">Unconfigured (No rates set yet)</option>
                <option value="flat_rate">Flat Rate (INR)</option>
                <option value="threshold_free">Flat Rate with Free-Shipping Threshold</option>
              </Select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Flat Delivery Charge (₹)" htmlFor="ship-flat" hint="Leave blank if unconfigured">
                <Input
                  id="ship-flat"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canUpdate}
                  value={form.flat_rate_inr}
                  onChange={(e) => setForm((p) => ({ ...p, flat_rate_inr: e.target.value }))}
                />
              </Field>
              <Field label="Free Shipping Threshold (₹)" htmlFor="ship-free" hint="Optional minimum order value">
                <Input
                  id="ship-free"
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!canUpdate}
                  value={form.free_shipping_threshold_inr}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, free_shipping_threshold_inr: e.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Minimum Handling Days" htmlFor="ship-min">
                <Input
                  id="ship-min"
                  type="number"
                  min="0"
                  disabled={!canUpdate}
                  value={form.handling_days_min}
                  onChange={(e) => setForm((p) => ({ ...p, handling_days_min: e.target.value }))}
                />
              </Field>
              <Field label="Maximum Handling Days" htmlFor="ship-max">
                <Input
                  id="ship-max"
                  type="number"
                  min="0"
                  disabled={!canUpdate}
                  value={form.handling_days_max}
                  onChange={(e) => setForm((p) => ({ ...p, handling_days_max: e.target.value }))}
                />
              </Field>
            </div>

            <Field label="Shipping Policy Notes" htmlFor="ship-notes">
              <Textarea
                id="ship-notes"
                rows={3}
                disabled={!canUpdate}
                value={form.shipping_notes}
                onChange={(e) => setForm((p) => ({ ...p, shipping_notes: e.target.value }))}
                placeholder="Only document accurate delivery terms you actually fulfill."
              />
            </Field>

            <Field label="Manual Tracking Workflow Notes" htmlFor="ship-track">
              <Textarea
                id="ship-track"
                rows={2}
                disabled={!canUpdate}
                value={form.manual_tracking_instructions}
                onChange={(e) =>
                  setForm((p) => ({ ...p, manual_tracking_instructions: e.target.value }))
                }
                placeholder="Internal notes for Delivery Manager when entering manual tracking references on orders."
              />
            </Field>

            <Checkbox
              id="ship-active"
              label="Shipping configuration is active"
              checked={form.is_active}
              disabled={!canUpdate}
              onChange={(checked) => setForm((p) => ({ ...p, is_active: checked }))}
            />

            {canUpdate && (
              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" loading={saving}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Shipping Settings
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}
    </div>
  )
}
