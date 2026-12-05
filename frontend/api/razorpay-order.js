export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET

  if (!keyId || !keySecret) {
    return res.status(200).json({
      configured: false,
      message: 'Server-side RAZORPAY_KEY_SECRET not set; using Razorpay Test Mode Checkout.',
    })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const amountPaise = Math.round(Number(body.amountPaise || 0))
    const receipt = String(body.receipt || `bz_${Date.now()}`).slice(0, 40)

    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return res.status(400).json({ error: 'Minimum payable amount is ₹1.00 (100 paise).' })
    }

    const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          order_number: receipt,
          platform: 'BUYZEN',
        },
      }),
    })

    const data = await rzpRes.json()
    if (!rzpRes.ok) {
      return res.status(rzpRes.status).json({ error: data?.error?.description || 'Razorpay order creation failed' })
    }

    return res.status(200).json({
      configured: true,
      orderId: data.id,
      amount: data.amount,
      currency: data.currency,
    })
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal server error' })
  }
}
