import { useCallback, useEffect, useState } from 'react'
import { MapPin, Plus, Save, Trash2, Truck } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ErrorState, PageHeader, Skeleton } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatINR, logAdminActivity } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'

export function ShippingPage() {
  const { user, hasPermission } = useAuth()
  const toast = useToast()
  const canUpdate = hasPermission('shipping.update')

  const [form, setForm] = useState(null)
  const [methods, setMethods] = useState([])
  const [pincodes, setPincodes] = useState([])
  const [newMethod, setNewMethod] = useState({ code: '', name: '', charge_inr: '0', free_threshold_inr: '', estimated_days_min: '2', estimated_days_max: '5' })
  const [newPin, setNewPin] = useState({ pincode: '', city: '', state: '', is_serviceable: true, extra_charge_inr: '0', estimated_days: '4' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const loadSettings = useCallback(async () => {
    if (!supabase) return
    setLoading(true)
    setError(null)
    try {
      const [shipRes, methRes, pinRes] = await Promise.all([
        supabase.from('shipping_settings').select('*').eq('id', true).single(),
        supabase.from('shipping_methods').select('*').order('display_order', { ascending: true }),
        supabase.from('serviceable_pincodes').select('*').order('pincode', { ascending: true }).limit(100),
      ])
      if (shipRes.error) throw shipRes.error
      const data = shipRes.data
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
      setMethods(methRes.error ? [] : methRes.data || [])
      setPincodes(pinRes.error ? [] : pinRes.data || [])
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

  const handleAddMethod = async (e) => {
    e.preventDefault()
    const cleanCode = newMethod.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
    if (!cleanCode || !newMethod.name.trim()) {
      toast.error('Method code and name are required.')
      return
    }
    const { error: err } = await supabase.from('shipping_methods').insert({
      code: cleanCode,
      name: newMethod.name.trim(),
      charge_inr: Number(newMethod.charge_inr || 0),
      free_threshold_inr: newMethod.free_threshold_inr === '' ? null : Number(newMethod.free_threshold_inr),
      estimated_days_min: newMethod.estimated_days_min === '' ? null : Number(newMethod.estimated_days_min),
      estimated_days_max: newMethod.estimated_days_max === '' ? null : Number(newMethod.estimated_days_max),
      is_active: true,
    })
    if (err) toast.error(formatSupabaseError(err, 'Could not add shipping method.'))
    else {
      toast.success('Shipping method added.')
      setNewMethod({ code: '', name: '', charge_inr: '0', free_threshold_inr: '', estimated_days_min: '2', estimated_days_max: '5' })
      await loadSettings()
    }
  }

  const handleToggleMethod = async (m) => {
    const { error: err } = await supabase.from('shipping_methods').update({ is_active: !m.is_active }).eq('id', m.id)
    if (err) toast.error(formatSupabaseError(err, 'Could not toggle method.'))
    else await loadSettings()
  }

  const handleSavePincode = async (e) => {
    e.preventDefault()
    if (!/^[1-9][0-9]{5}$/.test(newPin.pincode.trim())) {
      toast.error('Enter a valid 6-digit Indian PIN code.')
      return
    }
    const { error: err } = await supabase.from('serviceable_pincodes').upsert({
      pincode: newPin.pincode.trim(),
      city: newPin.city.trim() || null,
      state: newPin.state.trim() || null,
      is_serviceable: Boolean(newPin.is_serviceable),
      extra_charge_inr: Number(newPin.extra_charge_inr || 0),
      estimated_days: newPin.estimated_days === '' ? null : Number(newPin.estimated_days),
    })
    if (err) toast.error(formatSupabaseError(err, 'Could not save PIN code rule.'))
    else {
      toast.success(`PIN code ${newPin.pincode.trim()} saved.`)
      setNewPin({ pincode: '', city: '', state: '', is_serviceable: true, extra_charge_inr: '0', estimated_days: '4' })
      await loadSettings()
    }
  }

  const handleDeletePincode = async (pin) => {
    const { error: err } = await supabase.from('serviceable_pincodes').delete().eq('pincode', pin)
    if (!err) await loadSettings()
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipping & Delivery Configuration"
        subtitle="Configure checkout shipping rates, free-shipping thresholds, shipping methods, and optional PIN code delivery rules. Manual shipment tracking is active (live Shiprocket API remains deferred until explicitly approved)."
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

      {/* Shipping Methods & Optional PIN Code Serviceability */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Truck className="h-4 w-4 text-[var(--color-brand-primary)]" />
            Shipping Methods ({methods.length})
          </h2>
          {methods.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">No custom shipping methods yet. Core shipping policy above applies by default.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-xs">
              {methods.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-bold">{m.name} <span className="font-mono text-[var(--color-text-muted)]">({m.code})</span></p>
                    <p className="text-[var(--color-text-secondary)]">
                      {formatINR(m.charge_inr)} {m.free_threshold_inr != null ? `· Free above ${formatINR(m.free_threshold_inr)}` : ''}
                    </p>
                  </div>
                  {canUpdate && (
                    <Button variant="secondary" size="sm" onClick={() => handleToggleMethod(m)}>
                      <Badge tone={m.is_active ? 'success' : 'neutral'}>{m.is_active ? 'Active' : 'Inactive'}</Badge>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canUpdate && (
            <form onSubmit={handleAddMethod} className="grid gap-2.5 border-t border-[var(--color-border)] pt-3 sm:grid-cols-2">
              <Input placeholder="Code (e.g. express)" value={newMethod.code} onChange={(e) => setNewMethod((p) => ({ ...p, code: e.target.value }))} required />
              <Input placeholder="Name (e.g. Express Air)" value={newMethod.name} onChange={(e) => setNewMethod((p) => ({ ...p, name: e.target.value }))} required />
              <Input type="number" min="0" step="0.01" placeholder="Charge ₹" value={newMethod.charge_inr} onChange={(e) => setNewMethod((p) => ({ ...p, charge_inr: e.target.value }))} />
              <Button type="submit" variant="secondary" size="sm">
                <Plus className="h-3.5 w-3.5" /> Add Method
              </Button>
            </form>
          )}
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <MapPin className="h-4 w-4 text-[var(--color-brand-primary)]" />
            Optional PIN Code Availability Rules ({pincodes.length})
          </h2>
          {pincodes.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">All Indian PIN codes accepted by default. Add specific PIN rules to block delivery or add remote-area charges.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-xs">
              {pincodes.map((p) => (
                <li key={p.pincode} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-mono font-bold">{p.pincode} {p.city ? `— ${p.city}, ${p.state || ''}` : ''}</p>
                    <p className="text-[var(--color-text-muted)]">
                      {p.is_serviceable ? `Serviceable (+${formatINR(p.extra_charge_inr)})` : 'Blocked / Unserviceable'}
                    </p>
                  </div>
                  {canUpdate && (
                    <Button variant="ghost" size="sm" onClick={() => handleDeletePincode(p.pincode)}>
                      <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger)]" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canUpdate && (
            <form onSubmit={handleSavePincode} className="grid gap-2.5 border-t border-[var(--color-border)] pt-3 sm:grid-cols-2">
              <Input maxLength={6} placeholder="6-digit PIN" value={newPin.pincode} onChange={(e) => setNewPin((p) => ({ ...p, pincode: e.target.value }))} required />
              <Input placeholder="City (Optional)" value={newPin.city} onChange={(e) => setNewPin((p) => ({ ...p, city: e.target.value }))} />
              <Checkbox id="pin-serv" label="Serviceable" checked={newPin.is_serviceable} onChange={(v) => setNewPin((p) => ({ ...p, is_serviceable: v }))} />
              <Button type="submit" variant="secondary" size="sm">
                <Plus className="h-3.5 w-3.5" /> Save PIN Rule
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
