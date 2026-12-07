import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { calculateOrderGst, resolveIndianStateCode } from '../src/lib/gstEngine.js'
import { validateAppUrl } from '../src/lib/appUrls.js'
import { verifyCheckoutSignature, verifyWebhookSignature } from '../api/_lib/server.js'

const VALID_GSTIN = '29ABCDE1234F1Z5'

test('Indian State Code normalization resolves names, aliases, and 2-digit codes', () => {
  assert.equal(resolveIndianStateCode('Karnataka'), '29')
  assert.equal(resolveIndianStateCode('29'), '29')
  assert.equal(resolveIndianStateCode('KA'), '29')
  assert.equal(resolveIndianStateCode('Maharashtra'), '27')
  assert.equal(resolveIndianStateCode('New Delhi'), '07')
  assert.equal(resolveIndianStateCode('invalid-state'), null)
})

test('GST Engine: supports 0%, 5%, 12%, 18%, 28% exclusive intra-state (CGST + SGST only)', () => {
  for (const rate of [0, 5, 12, 18, 28]) {
    const res = calculateOrderGst({
      items: [{ unitPrice: 1000, quantity: 1, gstRate: rate }],
      isGstRegistered: true,
      gstin: VALID_GSTIN,
      taxPricingMode: 'tax_exclusive',
      sellerState: '29',
      buyerState: 'Karnataka',
    })
    assert.equal(res.supplyType, 'intra_state')
    assert.equal(res.igstTotal, 0)
    assert.equal(res.cgstTotal, (1000 * (rate / 2)) / 100)
    assert.equal(res.sgstTotal, (1000 * (rate / 2)) / 100)
    assert.equal(res.grandTotal, 1000 + (1000 * rate) / 100)
    assert.equal(res.grandTotalPaise, Math.round(res.grandTotal * 100))
  }
})

test('GST Engine: inter-state exclusive uses IGST only (CGST = SGST = 0)', () => {
  const res = calculateOrderGst({
    items: [{ unitPrice: 10000, quantity: 1, gstRate: 18 }],
    isGstRegistered: true,
    gstin: VALID_GSTIN,
    taxPricingMode: 'tax_exclusive',
    sellerState: 'Karnataka',
    buyerState: 'Maharashtra',
  })
  assert.equal(res.supplyType, 'inter_state')
  assert.equal(res.cgstTotal, 0)
  assert.equal(res.sgstTotal, 0)
  assert.equal(res.igstTotal, 1800)
  assert.equal(res.grandTotal, 11800)
})

test('GST Engine: inclusive pricing derives taxable value without double-taxing', () => {
  const res = calculateOrderGst({
    items: [{ unitPrice: 1180, quantity: 1, gstRate: 18 }],
    isGstRegistered: true,
    gstin: VALID_GSTIN,
    taxPricingMode: 'tax_inclusive',
    sellerState: '29',
    buyerState: 'Karnataka',
  })
  assert.equal(res.taxableAmount, 1000)
  assert.equal(res.cgstTotal, 90)
  assert.equal(res.sgstTotal, 90)
  assert.equal(res.igstTotal, 0)
  assert.equal(res.grandTotal, 1180)
})

test('GST Engine: prorates order-level coupon discounts across multiple tax slabs + shipping GST', () => {
  const res = calculateOrderGst({
    items: [
      { unitPrice: 1000, quantity: 1, gstRate: 18 },
      { unitPrice: 1000, quantity: 1, gstRate: 28 },
    ],
    orderDiscount: 200, // 100 allocated to each line -> net 900 each
    shippingCharge: 100,
    shippingTaxEnabled: true,
    shippingTaxRate: 18,
    isGstRegistered: true,
    gstin: VALID_GSTIN,
    taxPricingMode: 'tax_exclusive',
    sellerState: '29',
    buyerState: '27', // inter-state
  })
  assert.equal(res.subtotal, 2000)
  assert.equal(res.discountTotal, 200)
  assert.equal(res.taxableAmount, 1800)
  assert.equal(res.shippingTaxAmount, 18)
  // Item1 IGST = 900*0.18 = 162, Item2 IGST = 900*0.28 = 252, Shipping IGST = 18 => total IGST = 432
  assert.equal(res.igstTotal, 432)
  assert.equal(res.cgstTotal, 0)
  assert.equal(res.sgstTotal, 0)
  assert.equal(res.grandTotal, 2332)
  assert.equal(res.grandTotalPaise, 233200)
})

test('GST Engine: unregistered or missing GSTIN produces 0 GST safely', () => {
  const res = calculateOrderGst({
    items: [{ unitPrice: 5000, quantity: 1, gstRate: 18 }],
    isGstRegistered: false,
    gstin: '',
    taxPricingMode: 'tax_exclusive',
    sellerState: '29',
    buyerState: '29',
  })
  assert.equal(res.gstActive, false)
  assert.equal(res.taxTotal, 0)
  assert.equal(res.grandTotal, 5000)
})

test('Razorpay Checkout & Webhook HMAC-SHA256 verification enforce distinct secrets & tamper rejection', () => {
  const checkoutSecret = 'test_checkout_secret_only'
  const webhookSecret = 'test_webhook_secret_only'
  const orderId = 'order_Test12345'
  const paymentId = 'pay_Test67890'

  const validCheckoutSig = crypto
    .createHmac('sha256', checkoutSecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')

  assert.equal(verifyCheckoutSignature(orderId, paymentId, validCheckoutSig, checkoutSecret), true)
  assert.equal(verifyCheckoutSignature(orderId, 'pay_Tampered', validCheckoutSig, checkoutSecret), false)
  assert.equal(verifyCheckoutSignature(orderId, paymentId, validCheckoutSig, webhookSecret), false)

  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId } } } }))
  const validWebhookSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex')

  assert.equal(verifyWebhookSignature(rawBody, validWebhookSig, webhookSecret), true)
  assert.equal(verifyWebhookSignature(Buffer.from('{"tampered":true}'), validWebhookSig, webhookSecret), false)
  assert.equal(verifyWebhookSignature(rawBody, validWebhookSig, checkoutSecret), false)
})

test('Canonical Production URL validator enforces HTTPS and blocks localhost/paths in production', () => {
  assert.equal(validateAppUrl('https://buyzen-eight.vercel.app', { isProduction: true }).valid, true)
  assert.equal(validateAppUrl('https://buyzen-eight.vercel.app/', { isProduction: true }).url, 'https://buyzen-eight.vercel.app')
  assert.equal(validateAppUrl('http://buyzen-eight.vercel.app', { isProduction: true }).valid, false)
  assert.equal(validateAppUrl('http://127.0.0.1:5173', { isProduction: true }).valid, false)
  assert.equal(validateAppUrl('https://buyzen-eight.vercel.app/shop', { isProduction: true }).valid, false)
  assert.equal(validateAppUrl('http://127.0.0.1:5173', { isProduction: false }).valid, true)
})
