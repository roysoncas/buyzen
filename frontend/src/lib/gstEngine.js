/**
 * Centralized BUYZEN GST Calculation Engine (Pure JS reference & test engine).
 * Mirrors the PostgreSQL GST engine in phase4_production_payments_gst_invoices.sql:
 * - Supports 0%, 5%, 12%, 18%, 28% GST slabs
 * - Supports GST-inclusive and GST-exclusive pricing modes
 * - Prorates order-level coupon discounts across line items prior to tax computation
 * - Classifies intra-state (CGST + SGST) vs inter-state (IGST) using canonical 2-digit Indian GST State Codes
 * - Never applies CGST+SGST and IGST together
 * - Supports optional shipping GST and integer-paise payable totals
 */

export const INDIAN_STATES = [
  { code: '01', name: 'Jammu and Kashmir', aliases: ['jammu & kashmir', 'j&k', 'jk'] },
  { code: '02', name: 'Himachal Pradesh', aliases: ['hp'] },
  { code: '03', name: 'Punjab', aliases: ['pb'] },
  { code: '04', name: 'Chandigarh', aliases: ['ch'] },
  { code: '05', name: 'Uttarakhand', aliases: ['uttaranchal', 'uk', 'ua'] },
  { code: '06', name: 'Haryana', aliases: ['hr'] },
  { code: '07', name: 'Delhi', aliases: ['new delhi', 'nct of delhi', 'dl'] },
  { code: '08', name: 'Rajasthan', aliases: ['rj'] },
  { code: '09', name: 'Uttar Pradesh', aliases: ['up'] },
  { code: '10', name: 'Bihar', aliases: ['br'] },
  { code: '11', name: 'Sikkim', aliases: ['sk'] },
  { code: '12', name: 'Arunachal Pradesh', aliases: ['ar'] },
  { code: '13', name: 'Nagaland', aliases: ['nl'] },
  { code: '14', name: 'Manipur', aliases: ['mn'] },
  { code: '15', name: 'Mizoram', aliases: ['mz'] },
  { code: '16', name: 'Tripura', aliases: ['tr'] },
  { code: '17', name: 'Meghalaya', aliases: ['ml'] },
  { code: '18', name: 'Assam', aliases: ['as'] },
  { code: '19', name: 'West Bengal', aliases: ['wb'] },
  { code: '20', name: 'Jharkhand', aliases: ['jh'] },
  { code: '21', name: 'Odisha', aliases: ['orissa', 'od', 'or'] },
  { code: '22', name: 'Chhattisgarh', aliases: ['chattisgarh', 'cg', 'ct'] },
  { code: '23', name: 'Madhya Pradesh', aliases: ['mp'] },
  { code: '24', name: 'Gujarat', aliases: ['gj'] },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', aliases: ['daman and diu', 'dn', 'dd'] },
  { code: '27', name: 'Maharashtra', aliases: ['mh'] },
  { code: '29', name: 'Karnataka', aliases: ['ka'] },
  { code: '30', name: 'Goa', aliases: ['ga'] },
  { code: '31', name: 'Lakshadweep', aliases: ['ld'] },
  { code: '32', name: 'Kerala', aliases: ['kl'] },
  { code: '33', name: 'Tamil Nadu', aliases: ['tamilnadu', 'tn'] },
  { code: '34', name: 'Puducherry', aliases: ['pondicherry', 'py'] },
  { code: '35', name: 'Andaman and Nicobar Islands', aliases: ['andaman & nicobar', 'an'] },
  { code: '36', name: 'Telangana', aliases: ['ts', 'tg'] },
  { code: '37', name: 'Andhra Pradesh', aliases: ['ap'] },
  { code: '38', name: 'Ladakh', aliases: ['la'] },
]

export const SUPPORTED_GST_SLABS = [0, 5, 12, 18, 28]

export function round2(value, mode = 'half_up') {
  const num = Number(value || 0)
  if (!Number.isFinite(num)) return 0
  if (mode === 'floor') return Math.floor(num * 100 + 1e-9) / 100
  if (mode === 'ceil') return Math.ceil(num * 100 - 1e-9) / 100
  return Math.round((num + Number.EPSILON) * 100) / 100
}

export function resolveIndianStateCode(input) {
  const raw = String(input || '').trim()
  if (!raw) return null
  const digits = raw.replace(/\D/g, '')
  const padded = digits.length > 0 && digits.length <= 2 ? digits.padStart(2, '0') : ''
  const lower = raw.toLowerCase()
  const match = INDIAN_STATES.find(
    (s) =>
      (padded && s.code === padded) ||
      s.name.toLowerCase() === lower ||
      s.aliases.includes(lower),
  )
  return match ? match.code : null
}

/**
 * Pure calculation engine for checkout & automated GST unit tests.
 */
export function calculateOrderGst({
  items = [],
  orderDiscount = 0,
  shippingCharge = 0,
  shippingTaxEnabled = false,
  shippingTaxRate = 0,
  isGstRegistered = false,
  gstin = '',
  taxPricingMode = 'unconfigured', // 'tax_inclusive' | 'tax_exclusive' | 'unconfigured'
  sellerState = '',
  buyerState = '',
  roundingMode = 'half_up',
}) {
  const gstActive =
    Boolean(isGstRegistered) &&
    String(gstin || '').trim().length === 15 &&
    (taxPricingMode === 'tax_inclusive' || taxPricingMode === 'tax_exclusive')

  const sellerCode = resolveIndianStateCode(sellerState)
  const buyerCode = resolveIndianStateCode(buyerState)
  const intraState = sellerCode && buyerCode ? sellerCode === buyerCode : true

  const grossLines = items.map((it) => {
    const qty = Math.max(0, Number(it.quantity || 0))
    const unitPrice = Math.max(0, Number(it.unitPrice || 0))
    const itemDiscount = Math.max(0, Number(it.itemDiscount || 0))
    const lineGross = Math.max(0, round2(unitPrice * qty - itemDiscount, roundingMode))
    return { ...it, quantity: qty, unitPrice, itemDiscount, lineGross }
  })

  const subtotal = round2(
    grossLines.reduce((acc, l) => acc + l.lineGross, 0),
    roundingMode,
  )
  const appliedOrderDiscount = Math.min(subtotal, Math.max(0, round2(orderDiscount, roundingMode)))

  let allocatedSoFar = 0
  let taxableTotal = 0
  let cgstTotal = 0
  let sgstTotal = 0
  let igstTotal = 0

  const lineBreakdown = grossLines.map((line, index) => {
    let couponShare = 0
    if (appliedOrderDiscount > 0 && subtotal > 0) {
      if (index === grossLines.length - 1) {
        couponShare = Math.max(0, round2(appliedOrderDiscount - allocatedSoFar, roundingMode))
      } else {
        couponShare = round2((line.lineGross / subtotal) * appliedOrderDiscount, roundingMode)
      }
      allocatedSoFar = round2(allocatedSoFar + couponShare, roundingMode)
    }

    const netLine = Math.max(0, round2(line.lineGross - couponShare, roundingMode))
    const gstRate = gstActive ? Math.max(0, Number(line.gstRate || 0)) : 0
    let taxableValue = netLine
    let cgst = 0
    let sgst = 0
    let igst = 0

    if (gstActive && gstRate > 0) {
      if (taxPricingMode === 'tax_inclusive') {
        taxableValue = round2(netLine / (1 + gstRate / 100), roundingMode)
        const totalTax = round2(netLine - taxableValue, roundingMode)
        if (intraState) {
          cgst = round2(totalTax / 2, roundingMode)
          sgst = round2(totalTax - cgst, roundingMode)
        } else {
          igst = totalTax
        }
      } else {
        taxableValue = netLine
        if (intraState) {
          cgst = round2((taxableValue * (gstRate / 2)) / 100, roundingMode)
          sgst = round2((taxableValue * (gstRate / 2)) / 100, roundingMode)
        } else {
          igst = round2((taxableValue * gstRate) / 100, roundingMode)
        }
      }
    }

    taxableTotal = round2(taxableTotal + taxableValue, roundingMode)
    cgstTotal = round2(cgstTotal + cgst, roundingMode)
    sgstTotal = round2(sgstTotal + sgst, roundingMode)
    igstTotal = round2(igstTotal + igst, roundingMode)

    return {
      ...line,
      couponShare,
      netLine,
      gstRate,
      taxableValue,
      cgst,
      sgst,
      igst,
    }
  })

  const shipping = Math.max(0, round2(shippingCharge, roundingMode))
  let shippingCgst = 0
  let shippingSgst = 0
  let shippingIgst = 0
  let shippingTax = 0

  if (gstActive && shippingTaxEnabled && shipping > 0 && Number(shippingTaxRate) > 0) {
    const rate = Number(shippingTaxRate)
    if (intraState) {
      shippingCgst = round2((shipping * (rate / 2)) / 100, roundingMode)
      shippingSgst = round2((shipping * (rate / 2)) / 100, roundingMode)
      shippingTax = round2(shippingCgst + shippingSgst, roundingMode)
    } else {
      shippingIgst = round2((shipping * rate) / 100, roundingMode)
      shippingTax = shippingIgst
    }
    cgstTotal = round2(cgstTotal + shippingCgst, roundingMode)
    sgstTotal = round2(sgstTotal + shippingSgst, roundingMode)
    igstTotal = round2(igstTotal + shippingIgst, roundingMode)
  }

  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal, roundingMode)
  const itemTaxAdded =
    gstActive && taxPricingMode === 'tax_exclusive' ? round2(taxTotal - shippingTax, roundingMode) : 0
  const grandTotal = Math.max(
    0,
    round2(subtotal - appliedOrderDiscount + shipping + itemTaxAdded + shippingTax, roundingMode),
  )

  return {
    gstActive,
    supplyType: intraState ? 'intra_state' : 'inter_state',
    sellerStateCode: sellerCode,
    buyerStateCode: buyerCode,
    subtotal,
    discountTotal: appliedOrderDiscount,
    taxableAmount: taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    shippingCharge: shipping,
    shippingTaxAmount: shippingTax,
    grandTotal,
    grandTotalPaise: Math.round(grandTotal * 100),
    lines: lineBreakdown,
  }
}
