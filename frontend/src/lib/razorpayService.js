import { supabase } from './supabaseClient'

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'

let scriptPromise = null

export const RAZORPAY_PAYMENT_MODES = [
  {
    id: 'all',
    label: 'All Razorpay Modes',
    subtitle: 'UPI / QR, Cards, Netbanking, Wallets & EMI (subject to account activation)',
    badge: 'Recommended',
    isOnline: true,
  },
  {
    id: 'upi',
    label: 'UPI / QR Code',
    subtitle: 'Google Pay, PhonePe, Paytm, BHIM UPI',
    badge: 'Instant',
    isOnline: true,
  },
  {
    id: 'card',
    label: 'Credit / Debit Cards',
    subtitle: 'Visa, Mastercard, RuPay, Amex',
    badge: null,
    isOnline: true,
  },
  {
    id: 'netbanking',
    label: 'Netbanking',
    subtitle: 'SBI, HDFC, ICICI, Axis & Indian banks',
    badge: null,
    isOnline: true,
  },
  {
    id: 'wallet',
    label: 'Mobile Wallets',
    subtitle: 'Supported Razorpay wallets',
    badge: null,
    isOnline: true,
  },
  {
    id: 'emi',
    label: 'EMI & Pay Later',
    subtitle: 'Eligible EMI & Pay Later options',
    badge: null,
    isOnline: true,
  },
  {
    id: 'cod',
    label: 'Cash on Delivery (COD)',
    subtitle: 'Pay upon delivery (available only when enabled by store admin)',
    badge: 'Pay on Delivery',
    isOnline: false,
  },
]

export function getRazorpayKeyId() {
  return String(import.meta.env.VITE_RAZORPAY_KEY_ID || '').trim()
}

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'))
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true })
      existing.addEventListener(
        'error',
        () => {
          scriptPromise = null
          reject(new Error('Could not load Razorpay Checkout script.'))
        },
        { once: true },
      )
      return
    }

    const script = document.createElement('script')
    script.src = RAZORPAY_SCRIPT_URL
    script.async = true
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay)
      } else {
        scriptPromise = null
        reject(new Error('Razorpay SDK initialized without window.Razorpay.'))
      }
    }
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Failed to load Razorpay Checkout. Check internet connectivity or blockers.'))
    }
    document.head.appendChild(script)
  })

  return scriptPromise
}

function buildDisplayConfig(selectedMode) {
  if (!selectedMode || selectedMode === 'all' || selectedMode === 'cod') {
    return undefined
  }
  const methodMap = {
    upi: { name: 'Pay via UPI / QR', instruments: [{ method: 'upi' }] },
    card: { name: 'Pay via Card', instruments: [{ method: 'card' }] },
    netbanking: { name: 'Pay via Netbanking', instruments: [{ method: 'netbanking' }] },
    wallet: { name: 'Pay via Wallet', instruments: [{ method: 'wallet' }] },
    emi: { name: 'Pay via EMI / Pay Later', instruments: [{ method: 'emi' }, { method: 'paylater' }] },
  }
  const chosen = methodMap[selectedMode]
  if (!chosen) return undefined

  return {
    blocks: { preferred: chosen },
    sequence: ['block.preferred'],
    preferences: { show_default_blocks: true },
  }
}

async function getAccessToken() {
  if (!supabase) throw new Error('Supabase client is not configured.')
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) throw new Error('Please sign in again to continue payment.')
  return token
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return digits
  if (digits.length > 10) return digits.slice(-10)
  return ''
}

/**
 * Strictly server-backed Razorpay Checkout flow:
 * 1. Requests authoritative Razorpay Order from /api/razorpay-order (never sends amount from browser).
 * 2. Opens Razorpay Standard Checkout with server-issued order_id & amount_paise.
 * 3. Sends callback signature to /api/razorpay-verify for HMAC-SHA256 verification & DB finalization.
 * Never marks an order as paid from client callbacks alone.
 */
export async function initiateVerifiedRazorpayPayment({
  order,
  selectedMode = 'all',
  customer = {},
}) {
  const token = await getAccessToken()

  const orderRes = await fetch('/api/razorpay-order', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      orderId: order.id,
      selectedMode,
    }),
  })

  const orderData = await orderRes.json().catch(() => ({}))
  if (!orderRes.ok) {
    throw new Error(
      orderData?.error ||
        'Could not create verified Razorpay order. Ensure backend payment secrets are configured.',
    )
  }

  const RazorpayCtor = await loadRazorpayCheckoutScript()
  const displayConfig = buildDisplayConfig(selectedMode)

  return new Promise((resolve) => {
    let settled = false
    let lastFailure = null

    const options = {
      key: orderData.keyId || getRazorpayKeyId(),
      amount: orderData.amountPaise,
      currency: orderData.currency || 'INR',
      order_id: orderData.razorpayOrderId,
      name: 'BUYZEN',
      description: `Order ${orderData.orderNumber || order.order_number || ''}`.trim(),
      ...(displayConfig ? { config: { display: displayConfig } } : {}),
      prefill: {
        name: customer?.name || '',
        email: customer?.email || '',
        contact: normalizePhone(customer?.phone),
      },
      notes: {
        buyzen_order_id: order.id,
        buyzen_order_number: orderData.orderNumber || order.order_number || '',
      },
      theme: { color: '#0B0F17' },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (settled) return
          settled = true
          if (lastFailure) {
            resolve({
              status: 'failed',
              errorCode: lastFailure.code,
              errorDescription: lastFailure.description,
            })
          } else {
            resolve({ status: 'dismissed' })
          }
        },
      },
      handler: async (response) => {
        if (settled) return
        settled = true
        try {
          const verifyRes = await fetch('/api/razorpay-verify', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              internalOrderId: order.id,
              razorpay_order_id: response?.razorpay_order_id,
              razorpay_payment_id: response?.razorpay_payment_id,
              razorpay_signature: response?.razorpay_signature,
            }),
          })
          const verifyData = await verifyRes.json().catch(() => ({}))
          if (!verifyRes.ok) {
            resolve({
              status: 'verification_pending',
              errorDescription:
                verifyData?.error ||
                'Payment received by Razorpay, awaiting backend verification/webhook confirmation.',
            })
            return
          }
          resolve({
            status: verifyData.verified ? 'paid' : verifyData.payment_status || 'pending',
            ...verifyData,
          })
        } catch (err) {
          resolve({
            status: 'verification_pending',
            errorDescription:
              err?.message ||
              'Network interrupted during verification. Your order status will sync automatically via webhook.',
          })
        }
      },
    }

    const rzp = new RazorpayCtor(options)
    rzp.on('payment.failed', (failEvent) => {
      // Do NOT settle the promise here: Razorpay keeps the modal open for in-modal retries.
      // If the customer switches mode (e.g. from UPI/Wallet to Card/Netbanking) and succeeds,
      // handler() must still fire and verify the payment server-side.
      const rawDesc = String(failEvent?.error?.description || 'Payment failed in Razorpay Checkout.')
      const rawCode = failEvent?.error?.code || null
      const friendlyDesc = /exceeds maximum amount/i.test(rawDesc)
        ? `${rawDesc} Razorpay Test Mode or this payment method may cap single payments (often ₹50,000). Try Credit/Debit Card, Netbanking, a smaller test order, or raise your per-transaction limit in Razorpay Dashboard.`
        : rawDesc
      lastFailure = { code: rawCode, description: friendlyDesc }
    })
    rzp.open()
  })
}

export async function initiateServerRefund({
  paymentRecordId,
  amountInr,
  reason,
  restockApproved = false,
}) {
  const token = await getAccessToken()
  const res = await fetch('/api/razorpay-refund', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paymentRecordId, amountInr, reason, restockApproved }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'Refund request failed.')
  return data
}

export async function reconcileOrderPayment(orderId) {
  const token = await getAccessToken()
  const res = await fetch('/api/razorpay-reconcile', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ orderId }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error || 'Payment reconciliation failed.')
  return data
}

export async function fetchBackendConfigStatus() {
  try {
    const token = await getAccessToken()
    const res = await fetch('/api/config-status', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}
