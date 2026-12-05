import { useCallback, useEffect, useState } from 'react'
import { Mail, MapPin, MessageSquarePlus, Phone, Send, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/FeedbackStates'
import { Field, Input, Select, Textarea } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatDateTime, formatINR } from '../../lib/formatters'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import { createCustomerSupportTicket } from '../staff_portal/services/staffService'

export function SupportPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [biz, setBiz] = useState(null)
  const [ship, setShip] = useState(null)
  const [tickets, setTickets] = useState([])
  const [orders, setOrders] = useState([])

  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('order_issue')
  const [orderId, setOrderId] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadSupportData = useCallback(async () => {
    if (!supabase) return
    const [bRes, sRes] = await Promise.all([
      supabase.from('business_settings').select('*').eq('id', true).maybeSingle(),
      supabase.from('shipping_settings').select('*').eq('id', true).maybeSingle(),
    ])
    setBiz(bRes.data || null)
    setShip(sRes.data || null)

    if (user?.id) {
      const [tktRes, ordRes] = await Promise.all([
        supabase
          .from('support_tickets')
          .select('*, support_ticket_notes(id, note, is_internal, created_at)')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false }),
        supabase.rpc('customer_list_orders'),
      ])
      if (!tktRes.error) setTickets(tktRes.data || [])
      if (!ordRes.error && Array.isArray(ordRes.data)) setOrders(ordRes.data)
    }
  }, [user?.id])

  useEffect(() => {
    void loadSupportData()
  }, [loadSupportData])

  const handleSubmitTicket = async (e) => {
    e.preventDefault()
    if (subject.trim().length < 3 || description.trim().length < 5) {
      toast.error('Enter a subject (3+ chars) and description (5+ chars).')
      return
    }
    setSubmitting(true)
    try {
      const created = await createCustomerSupportTicket({
        subject: subject.trim(),
        description: description.trim(),
        category,
        orderId: orderId || null,
      })
      toast.success(`Support ticket ${created.ticket_number} submitted!`)
      setSubject('')
      setDescription('')
      setOrderId('')
      await loadSupportData()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not submit support request.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Customer Support</h1>
        <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
          Official BUYZEN contact details, shipping policies, and customer support requests.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="space-y-4 p-6">
          <h2 className="text-base font-bold">Contact BUYZEN</h2>
          <div className="space-y-3 text-sm text-[var(--color-text-secondary)]">
            <p className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-[var(--color-brand-primary)]" />
              <span>{biz?.support_email || 'Support email not configured yet in Admin Settings.'}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 text-[var(--color-brand-primary)]" />
              <span>{biz?.support_phone || 'Support phone not configured yet in Admin Settings.'}</span>
            </p>
            <p className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-primary)]" />
              <span>{biz?.business_address || 'India-wide online store.'}</span>
            </p>
          </div>
        </Card>

        <Card className="space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Truck className="h-4 w-4 text-[var(--color-brand-primary)]" />
            Shipping &amp; Delivery
          </h2>
          <div className="space-y-2 text-sm text-[var(--color-text-secondary)]">
            {ship?.is_active ? (
              <>
                <p>
                  Mode: <strong className="text-[var(--color-text-primary)]">{ship.shipping_mode}</strong>
                </p>
                {ship.flat_rate_inr != null && <p>Standard Charge: {formatINR(ship.flat_rate_inr)}</p>}
                {ship.free_shipping_threshold_inr != null && (
                  <p>Free shipping above: {formatINR(ship.free_shipping_threshold_inr)}</p>
                )}
                {ship.shipping_notes && <p className="text-xs">{ship.shipping_notes}</p>}
              </>
            ) : (
              <p>
                Delivery charges and handling policies are shown transparently at checkout once
                configured by the store administrator.
              </p>
            )}
          </div>
        </Card>
      </div>

      {/* Real Customer Support Request Form */}
      <Card className="p-6">
        <div className="mb-4 flex items-center gap-2">
          <MessageSquarePlus className="h-5 w-5 text-[var(--color-brand-primary)]" />
          <h2 className="text-lg font-extrabold">Submit a Support Request</h2>
        </div>

        {!user ? (
          <EmptyState
            title="Sign in to open or track support tickets"
            description="Customer support tickets are linked securely to your BUYZEN customer account."
            action={
              <Link to="/login?redirect=/support">
                <Button variant="primary" size="sm">Sign In / Register</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <form onSubmit={handleSubmitTicket} className="space-y-4 lg:col-span-6">
              <Field label="Subject" htmlFor="cs-subj" required>
                <Input
                  id="cs-subj"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary of your question or issue"
                  required
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Category" htmlFor="cs-cat">
                  <Select id="cs-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="order_issue">Order Issue</option>
                    <option value="delivery">Delivery &amp; Tracking</option>
                    <option value="product_query">Product Question</option>
                    <option value="return_refund">Return / Refund</option>
                    <option value="account">Account Help</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                <Field label="Related Order (Optional)" htmlFor="cs-ord">
                  <Select id="cs-ord" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                    <option value="">None / General</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} ({formatINR(o.grand_total)})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Details" htmlFor="cs-desc" required>
                <Textarea
                  id="cs-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe how our support team can assist you…"
                  required
                />
              </Field>
              <Button type="submit" variant="primary" size="md" loading={submitting}>
                <Send className="h-4 w-4" />
                Submit Support Ticket
              </Button>
            </form>

            <div className="space-y-3 lg:col-span-6">
              <h3 className="text-sm font-bold">My Support Tickets ({tickets.length})</h3>
              {tickets.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted)]">You have not submitted any support tickets yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {tickets.map((t) => {
                    const publicNotes = (t.support_ticket_notes || []).filter((n) => !n.is_internal)
                    return (
                      <li key={t.id} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[var(--color-brand-primary)]">{t.ticket_number}</span>
                          <Badge tone={t.status === 'resolved' || t.status === 'closed' ? 'success' : 'brand'}>
                            {t.status.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm font-bold text-[var(--color-text-primary)]">{t.subject}</p>
                        <p className="mt-0.5 text-[var(--color-text-secondary)]">{t.description}</p>
                        <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">{formatDateTime(t.created_at)}</p>
                        {publicNotes.length > 0 && (
                          <div className="mt-2 space-y-1 border-t border-[var(--color-border)] pt-2">
                            {publicNotes.map((n) => (
                              <p key={n.id} className="text-[11px] text-[var(--color-text-primary)]">
                                <strong>Support Reply:</strong> {n.note}
                              </p>
                            ))}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
