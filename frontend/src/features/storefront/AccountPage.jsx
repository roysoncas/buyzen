import { useCallback, useEffect, useState } from 'react'
import {
  ChevronRight,
  Edit3,
  Heart,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  Plus,
  Save,
  Star,
  Trash2,
  User,
  XCircle,
} from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState, Skeleton } from '../../components/ui/FeedbackStates'
import { Checkbox, Field, Input, Select } from '../../components/ui/FormFields'
import { useToast } from '../../hooks/useToast'
import { formatDate, formatDateTime, formatINR } from '../../lib/formatters'
import { useI18n } from '../../lib/i18n'
import { formatSupabaseError, supabase } from '../../lib/supabaseClient'
import { useAuth } from '../auth/AuthContext'
import {
  deleteCustomerAddress,
  fetchCustomerOrders,
  listCustomerAddresses,
  saveCustomerAddress,
} from './services/accountService'
import { useStore } from './StoreContext'

const EMPTY_ADDR = {
  label: 'Home',
  recipient_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  pincode: '',
  is_default_shipping: true,
  is_default_billing: true,
}

export function AccountPage({ defaultTab = 'profile' }) {
  const { user, loading: authLoading, signOut } = useAuth()
  const { language, setLanguage } = useI18n()
  const { wishlistIds } = useStore()
  const toast = useToast()

  const [tab, setTab] = useState(defaultTab)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [changingPass, setChangingPass] = useState(false)

  const [addresses, setAddresses] = useState([])
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR)
  const [editingAddrId, setEditingAddrId] = useState(null)
  const [showAddrForm, setShowAddrForm] = useState(false)
  const [savingAddr, setSavingAddr] = useState(false)

  const [orders, setOrders] = useState([])
  const [myReviews, setMyReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingProfile, setSavingProfile] = useState(false)

  useEffect(() => {
    setTab(defaultTab)
  }, [defaultTab])

  const loadAccount = useCallback(async () => {
    if (!supabase || !user) return
    setLoading(true)
    try {
      const [profRes, addrList, ordList, revRes] = await Promise.all([
        supabase.from('user_profiles').select('*').eq('id', user.id).maybeSingle(),
        listCustomerAddresses(user.id).catch(() => []),
        fetchCustomerOrders().catch(() => []),
        supabase
          .from('product_reviews')
          .select('id, rating, title, comment, created_at, products(name, slug)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
      ])

      if (profRes.data) {
        setFullName(profRes.data.full_name || '')
        setPhone(profRes.data.phone || '')
      }
      setAddresses(addrList || [])
      setOrders(ordList || [])
      setMyReviews(revRes.error ? [] : revRes.data || [])
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void loadAccount()
  }, [loadAccount])

  if (!authLoading && !user) {
    return <Navigate to="/login" replace />
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          preferred_language: language,
        })
        .eq('id', user.id)
      if (error) throw error
      toast.success('Profile updated.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update profile.'))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.')
      return
    }
    setChangingPass(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setNewPassword('')
      toast.success('Password changed successfully.')
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not update password.'))
    } finally {
      setChangingPass(false)
    }
  }

  const handleSaveAddress = async (e) => {
    e.preventDefault()
    setSavingAddr(true)
    try {
      await saveCustomerAddress(user.id, addrForm, editingAddrId)
      toast.success(editingAddrId ? 'Address updated.' : 'Address saved.')
      setShowAddrForm(false)
      setEditingAddrId(null)
      setAddrForm(EMPTY_ADDR)
      await loadAccount()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not save address.'))
    } finally {
      setSavingAddr(false)
    }
  }

  const handleDeleteAddress = async (id) => {
    if (!window.confirm('Delete this saved address?')) return
    try {
      await deleteCustomerAddress(user.id, id)
      toast.info('Address deleted.')
      await loadAccount()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not delete address.'))
    }
  }

  const handleCancelOrder = async (order) => {
    if (!window.confirm(`Cancel order ${order.order_number}? Reserved stock will be released.`)) {
      return
    }
    try {
      const { error } = await supabase.rpc('customer_cancel_order', {
        p_order_id: order.id,
        p_reason: 'Cancelled by customer from My Account',
      })
      if (error) throw error
      toast.success(`Order ${order.order_number} cancelled.`)
      await loadAccount()
    } catch (err) {
      toast.error(formatSupabaseError(err, 'Could not cancel order.'))
    }
  }

  const handleDeleteReview = async (reviewId) => {
    const { error } = await supabase
      .from('product_reviews')
      .delete()
      .eq('id', reviewId)
      .eq('user_id', user.id)
    if (error) {
      toast.error(formatSupabaseError(error, 'Could not delete review.'))
    } else {
      toast.info('Review deleted.')
      await loadAccount()
    }
  }

  const navItems = [
    { key: 'profile', label: 'Profile & Security', to: '/account/profile', icon: User },
    { key: 'addresses', label: `Addresses (${addresses.length})`, to: '/account/addresses', icon: MapPin },
    { key: 'orders', label: `Orders (${orders.length})`, to: '/account/orders', icon: Package },
    { key: 'reviews', label: `My Reviews (${myReviews.length})`, to: null, icon: Star },
  ]

  return (
    <div className="mx-auto max-w-[var(--container-max)] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">My Account</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {fullName ? `${fullName} · ` : ''}
            {user?.email}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/wishlist">
            <Button variant="secondary" size="sm">
              <Heart className="h-4 w-4 text-rose-500" />
              Wishlist ({wishlistIds.length})
            </Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={signOut}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* Account Hub Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = tab === item.key
          if (item.to) {
            return (
              <Link
                key={item.key}
                to={item.to}
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[var(--color-brand-primary)] text-white shadow-xs'
                    : 'bg-[var(--color-surface-solid)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            )
          }
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[var(--color-brand-primary)] text-white shadow-xs'
                  : 'bg-[var(--color-surface-solid)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : tab === 'profile' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <h2 className="mb-4 text-base font-bold">Profile Information</h2>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <Field label="Email Address" htmlFor="acc-email">
                <Input id="acc-email" value={user?.email || ''} disabled />
              </Field>
              <Field label="Full Name" htmlFor="acc-name">
                <Input id="acc-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </Field>
              <Field label="Phone Number (India)" htmlFor="acc-phone">
                <Input
                  id="acc-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                />
              </Field>
              <Field label="Preferred Language" htmlFor="acc-lang">
                <Select
                  id="acc-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="en">English</option>
                  <option value="hi">हिंदी (Hindi)</option>
                </Select>
              </Field>
              <Button type="submit" variant="primary" size="sm" loading={savingProfile}>
                <Save className="h-4 w-4" />
                Save Profile
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="mb-4 text-base font-bold">Account Security</h2>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <Field label="New Password" htmlFor="acc-new-pass" required>
                <Input
                  id="acc-new-pass"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                />
              </Field>
              <Button type="submit" variant="secondary" size="sm" loading={changingPass}>
                <KeyRound className="h-4 w-4" />
                Change Password
              </Button>
            </form>
          </Card>
        </div>
      ) : tab === 'addresses' ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Saved Indian Delivery Addresses</h2>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingAddrId(null)
                setAddrForm({ ...EMPTY_ADDR, recipient_name: fullName, phone })
                setShowAddrForm((s) => !s)
              }}
            >
              <Plus className="h-4 w-4" />
              {showAddrForm ? 'Close Form' : 'Add New Address'}
            </Button>
          </div>

          {showAddrForm && (
            <Card className="p-6">
              <h3 className="mb-4 text-sm font-bold">
                {editingAddrId ? 'Edit Address' : 'Add New Address'}
              </h3>
              <form onSubmit={handleSaveAddress} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Label" htmlFor="addr-label">
                    <Select
                      id="addr-label"
                      value={addrForm.label}
                      onChange={(e) => setAddrForm((p) => ({ ...p, label: e.target.value }))}
                    >
                      <option value="Home">Home</option>
                      <option value="Office">Office</option>
                      <option value="Other">Other</option>
                    </Select>
                  </Field>
                  <Field label="Recipient Name" htmlFor="addr-name" required>
                    <Input
                      id="addr-name"
                      value={addrForm.recipient_name}
                      onChange={(e) => setAddrForm((p) => ({ ...p, recipient_name: e.target.value }))}
                      required
                    />
                  </Field>
                  <Field label="Mobile Number" htmlFor="addr-phone" required>
                    <Input
                      id="addr-phone"
                      value={addrForm.phone}
                      onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="10-digit Indian mobile"
                      required
                    />
                  </Field>
                </div>

                <Field label="Address Line 1" htmlFor="addr-1" required>
                  <Input
                    id="addr-1"
                    value={addrForm.address_line1}
                    onChange={(e) => setAddrForm((p) => ({ ...p, address_line1: e.target.value }))}
                    placeholder="Flat / House No., Building, Street"
                    required
                  />
                </Field>
                <Field label="Address Line 2 (Optional)" htmlFor="addr-2">
                  <Input
                    id="addr-2"
                    value={addrForm.address_line2}
                    onChange={(e) => setAddrForm((p) => ({ ...p, address_line2: e.target.value }))}
                    placeholder="Area, Landmark"
                  />
                </Field>

                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="City" htmlFor="addr-city" required>
                    <Input
                      id="addr-city"
                      value={addrForm.city}
                      onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                      required
                    />
                  </Field>
                  <Field label="State" htmlFor="addr-state" required>
                    <Input
                      id="addr-state"
                      value={addrForm.state}
                      onChange={(e) => setAddrForm((p) => ({ ...p, state: e.target.value }))}
                      placeholder="e.g. Maharashtra"
                      required
                    />
                  </Field>
                  <Field label="PIN Code" htmlFor="addr-pin" required>
                    <Input
                      id="addr-pin"
                      value={addrForm.pincode}
                      onChange={(e) => setAddrForm((p) => ({ ...p, pincode: e.target.value }))}
                      placeholder="6-digit PIN"
                      maxLength={6}
                      required
                    />
                  </Field>
                </div>

                <div className="flex flex-wrap gap-5">
                  <Checkbox
                    id="addr-def-ship"
                    label="Set as default shipping address"
                    checked={addrForm.is_default_shipping}
                    onChange={(val) => setAddrForm((p) => ({ ...p, is_default_shipping: val }))}
                  />
                  <Checkbox
                    id="addr-def-bill"
                    label="Set as default billing address"
                    checked={addrForm.is_default_billing}
                    onChange={(val) => setAddrForm((p) => ({ ...p, is_default_billing: val }))}
                  />
                </div>

                <div className="flex gap-2">
                  <Button type="submit" variant="primary" size="sm" loading={savingAddr}>
                    Save Address
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowAddrForm(false)
                      setEditingAddrId(null)
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {addresses.length === 0 ? (
            <EmptyState
              title="No saved addresses yet"
              description="Save your Indian delivery address once for faster checkout."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {addresses.map((addr) => (
                <Card key={addr.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{addr.label || 'Home'}</Badge>
                      {addr.is_default_shipping && <Badge tone="brand">Default Shipping</Badge>}
                    </div>
                    <p className="mt-2.5 text-sm font-bold">{addr.recipient_name}</p>
                    <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                      {addr.address_line1}
                      {addr.address_line2 ? `, ${addr.address_line2}` : ''}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {addr.city}, {addr.state} — {addr.pincode}, India
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--color-text-muted)]">
                      Phone: {addr.phone}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-2 border-t border-[var(--color-border)] pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setEditingAddrId(addr.id)
                        setAddrForm({
                          label: addr.label || 'Home',
                          recipient_name: addr.recipient_name,
                          phone: addr.phone,
                          address_line1: addr.address_line1,
                          address_line2: addr.address_line2 || '',
                          city: addr.city,
                          state: addr.state,
                          pincode: addr.pincode,
                          is_default_shipping: Boolean(addr.is_default_shipping),
                          is_default_billing: Boolean(addr.is_default_billing),
                        })
                        setShowAddrForm(true)
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDeleteAddress(addr.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      Delete
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'orders' ? (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <EmptyState
              title="No orders placed yet"
              description="Once you place an order, you can track status updates, shipping tracking references, and full order details here."
              action={
                <Link to="/shop">
                  <Button variant="primary" size="sm">Start Shopping</Button>
                </Link>
              }
            />
          ) : (
            orders.map((order) => (
              <Card key={order.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Package className="h-4 w-4 text-[var(--color-brand-primary)]" />
                      <Link
                        to={`/account/orders/${order.id}`}
                        className="font-mono text-sm font-bold hover:text-[var(--color-brand-primary)] hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      <Badge
                        tone={
                          order.order_status === 'delivered'
                            ? 'success'
                            : order.order_status === 'cancelled'
                              ? 'danger'
                              : 'brand'
                        }
                      >
                        {String(order.order_status || '').replace(/_/g, ' ')}
                      </Badge>
                      <Badge tone="neutral">{order.payment_status}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                      Placed {formatDateTime(order.placed_at)}
                      {order.manual_tracking_ref ? ` · Tracking: ${order.manual_tracking_ref}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <p className="tabular-nums text-base font-extrabold">
                      {formatINR(order.grand_total)}
                    </p>
                    <div className="flex items-center gap-2">
                      {['pending', 'confirmed'].includes(order.order_status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleCancelOrder(order)}
                          className="text-[var(--color-danger)]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      )}
                      <Link to={`/account/orders/${order.id}`}>
                        <Button variant="secondary" size="sm">
                          Details &amp; Timeline
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>

                <ul className="mt-3 divide-y divide-[var(--color-border)]/70 text-xs">
                  {(order.items || []).map((item) => (
                    <li key={item.id} className="flex justify-between py-2">
                      <span>
                        <strong>{item.product_name_snapshot}</strong>
                        {item.variant_snapshot?.variant_name
                          ? ` (${item.variant_snapshot.variant_name})`
                          : ''}{' '}
                        × {item.quantity}
                      </span>
                      <span className="tabular-nums font-semibold">{formatINR(item.line_total)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {myReviews.length === 0 ? (
            <EmptyState
              title="You haven't written any reviews yet"
              description="Share honest feedback on products you've explored or purchased."
            />
          ) : (
            myReviews.map((rev) => (
              <Card key={rev.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div>
                  <Link
                    to={`/product/${rev.products?.slug || ''}`}
                    className="text-sm font-bold hover:text-[var(--color-brand-primary)]"
                  >
                    {rev.products?.name || 'Product'}
                  </Link>
                  <div className="mt-1 flex items-center gap-1 text-amber-500">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-3.5 w-3.5 fill-current" />
                    ))}
                    <span className="ml-2 text-xs text-[var(--color-text-muted)]">
                      {formatDate(rev.created_at)}
                    </span>
                  </div>
                  {rev.title && <p className="mt-1.5 text-sm font-bold">{rev.title}</p>}
                  <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{rev.comment}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => handleDeleteReview(rev.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  Delete
                </Button>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  )
}
