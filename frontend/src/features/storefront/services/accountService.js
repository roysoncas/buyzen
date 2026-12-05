import { supabase } from '../../../lib/supabaseClient'

const INDIAN_PIN_REGEX = /^[1-9][0-9]{5}$/
const INDIAN_PHONE_REGEX = /^(\+91[\s-]?)?[6-9][0-9]{9}$/

export function validateIndianAddress(addr) {
  if (!addr.recipient_name?.trim()) return 'Recipient full name is required.'
  if (!INDIAN_PHONE_REGEX.test((addr.phone || '').trim())) {
    return 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +91 9876543210).'
  }
  if (!addr.address_line1?.trim()) return 'Address Line 1 is required.'
  if (!addr.city?.trim()) return 'City is required.'
  if (!addr.state?.trim()) return 'State is required.'
  if (!INDIAN_PIN_REGEX.test((addr.pincode || '').trim())) {
    return 'Enter a valid 6-digit Indian PIN code.'
  }
  return null
}

export async function listCustomerAddresses(userId) {
  if (!supabase || !userId) return []
  const { data, error } = await supabase
    .from('customer_addresses')
    .select('*')
    .eq('user_id', userId)
    .order('is_default_shipping', { ascending: false })
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function saveCustomerAddress(userId, form, editingId = null) {
  const validationErr = validateIndianAddress(form)
  if (validationErr) throw new Error(validationErr)

  if (form.is_default_shipping) {
    await supabase
      .from('customer_addresses')
      .update({ is_default_shipping: false })
      .eq('user_id', userId)
      .eq('is_default_shipping', true)
  }

  const payload = {
    user_id: userId,
    label: form.label?.trim() || 'Home',
    recipient_name: form.recipient_name.trim(),
    phone: form.phone.trim(),
    address_line1: form.address_line1.trim(),
    address_line2: form.address_line2?.trim() || null,
    city: form.city.trim(),
    state: form.state.trim(),
    pincode: form.pincode.trim(),
    country: 'India',
    is_default_shipping: Boolean(form.is_default_shipping),
    is_default_billing: Boolean(form.is_default_billing),
  }

  if (editingId) {
    const { error } = await supabase
      .from('customer_addresses')
      .update(payload)
      .eq('id', editingId)
      .eq('user_id', userId)
    if (error) throw error
  } else {
    const { error } = await supabase.from('customer_addresses').insert(payload)
    if (error) throw error
  }
}

export async function deleteCustomerAddress(userId, addressId) {
  const { error } = await supabase
    .from('customer_addresses')
    .delete()
    .eq('id', addressId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function fetchCustomerOrders() {
  if (!supabase) return []
  const { data, error } = await supabase.rpc('customer_list_orders')
  if (error) throw error
  return Array.isArray(data) ? data : []
}

export async function fetchCustomerOrderDetail(orderId) {
  if (!supabase || !orderId) return null
  const { data, error } = await supabase.rpc('customer_get_order_detail', {
    p_order_id: orderId,
  })
  if (error) throw error
  return data || null
}

export async function previewCustomerCheckout(shippingState = null, couponCode = null) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('customer_preview_checkout', {
    p_shipping_state: shippingState || null,
    p_coupon_code: couponCode?.trim() || null,
  })
  if (error) throw error
  return data
}

export async function recordCustomerPayment({
  orderId,
  providerPaymentId = null,
  providerOrderId = null,
  signature = null,
  paymentMethod = 'razorpay',
  paymentStatus = 'paid',
  safeMetadata = {},
}) {
  if (!supabase || !orderId) throw new Error('Order ID is required to record payment.')
  const { data, error } = await supabase.rpc('customer_record_payment', {
    p_order_id: orderId,
    p_provider_payment_id: providerPaymentId,
    p_provider_order_id: providerOrderId,
    p_payment_signature: signature,
    p_payment_method: paymentMethod,
    p_payment_status: paymentStatus,
    p_safe_metadata: safeMetadata,
  })
  if (error) throw error
  return data
}
