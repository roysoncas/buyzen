const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'
const DEFAULT_TEST_KEY_ID = 'rzp_test_U8GDnF2MZwaD6p'

let scriptPromise = null

export const RAZORPAY_PAYMENT_MODES = [
  {
    id: 'all',
    label: 'All Razorpay Modes',
    subtitle: 'UPI / QR, Cards, Netbanking, Wallets & EMI / Pay Later',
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
    subtitle: 'SBI, HDFC, ICICI, Axis & 50+ Indian banks',
    badge: null,
    isOnline: true,
  },
  {
    id: 'wallet',
    label: 'Mobile Wallets',
    subtitle: 'PhonePe, Amazon Pay, Mobikwik, Freecharge',
    badge: null,
    isOnline: true,
  },
  {
    id: 'emi',
    label: 'EMI & Pay Later',
    subtitle: 'Cardless EMI, Simpl, LazyPay, ZestMoney',
    badge: null,
    isOnline: true,
  },
  {
    id: 'cod',
    label: 'Cash on Delivery (COD)',
    subtitle: 'Pay by cash or UPI on doorstep delivery',
    badge: 'Pay Later',
    isOnline: false,
  },
]

export function getRazorpayKeyId() {
  const configured = import.meta.env.VITE_RAZORPAY_KEY_ID
  return configured && String(configured).trim() ? String(configured).trim() : DEFAULT_TEST_KEY_ID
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
      existing.addEventListener('error', () => {
        scriptPromise = null
        reject(new Error('Could not load Razorpay Checkout script.'))
      }, { once: true })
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
    blocks: {
      preferred: chosen,
    },
    sequence: ['block.preferred'],
    preferences: {
      show_default_blocks: true,
    },
  }
}

async function tryCreateServerRazorpayOrder(amountPaise, orderNumber) {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 3000)
    const res = await fetch('/api/razorpay-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountPaise, receipt: orderNumber }),
      signal: ctrl.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return null
    const data = await res.json()
    return data?.configured && data?.orderId ? data.orderId : null
  } catch {
    return null
  }
}

async function tryVerifyServerPayment(response) {
  if (!response?.razorpay_order_id || !response?.razorpay_signature) {
    return { verified: false, method: null }
  }
  try {
    const res = await fetch('/api/razorpay-verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(response),
    })
    if (!res.ok) return { verified: false, method: null }
    const data = await res.json()
    return {
      verified: Boolean(data?.verified),
      method: data?.method || null,
    }
  } catch {
    return { verified: false, method: null }
  }
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return digits
  if (digits.length > 10) return digits.slice(-10)
  return ''
}

/**
 * Opens Razorpay Standard Checkout supporting all Indian payment modes.
 * Returns { status: 'paid' | 'failed' | 'dismissed', ... }.
 */
export async function initiateRazorpayPayment({
  order,
  selectedMode = 'all',
  customer = {},
}) {
  const RazorpayCtor = await loadRazorpayCheckoutScript()
  const key = getRazorpayKeyId()
  const amountPaise = Math.max(100, Math.round(Number(order?.grand_total || 0) * 100))
  const serverOrderId = await tryCreateServerRazorpayOrder(amountPaise, order?.order_number)
  const displayConfig = buildDisplayConfig(selectedMode)

  return new Promise((resolve) => {
    let settled = false

    const options = {
      key,
      amount: amountPaise,
      currency: 'INR',
      name: 'BUYZEN',
      description: `Order ${order?.order_number || ''}`.trim(),
      ...(serverOrderId ? { order_id: serverOrderId } : {}),
      ...(displayConfig ? { config: { display: displayConfig } } : {}),
      prefill: {
        name: customer?.name || '',
        email: customer?.email || '',
        contact: normalizePhone(customer?.phone),
      },
      notes: {
        buyzen_order_id: order?.id || '',
        buyzen_order_number: order?.order_number || '',
        selected_mode: selectedMode,
      },
      theme: {
        color: '#2563EB',
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (settled) return
          settled = true
          resolve({
            status: 'dismissed',
            paymentMethod: selectedMode === 'all' ? 'razorpay' : selectedMode,
          })
        },
      },
      handler: async (response) => {
        if (settled) return
        settled = true
        const serverCheck = await tryVerifyServerPayment(response)
        resolve({
          status: 'paid',
          providerPaymentId: response?.razorpay_payment_id || null,
          providerOrderId: response?.razorpay_order_id || serverOrderId || null,
          signature: response?.razorpay_signature || null,
          paymentMethod:
            serverCheck.method || (selectedMode === 'all' ? 'razorpay' : selectedMode),
          verifiedServerSide: serverCheck.verified,
        })
      },
    }

    const rzp = new RazorpayCtor(options)
    rzp.on('payment.failed', (failEvent) => {
      if (settled) return
      settled = true
      const errInfo = failEvent?.error || {}
      resolve({
        status: 'failed',
        providerPaymentId: errInfo?.metadata?.payment_id || null,
        providerOrderId: errInfo?.metadata?.order_id || serverOrderId || null,
        paymentMethod: selectedMode === 'all' ? 'razorpay' : selectedMode,
        errorDescription: errInfo?.description || 'Payment failed in Razorpay Checkout.',
        errorReason: errInfo?.reason || null,
      })
    })
    rzp.open()
  })
}
