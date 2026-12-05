import crypto from 'node:crypto'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET

  if (!keyId || !keySecret) {
    return res.status(200).json({
      configured: false,
      verified: false,
    })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay signature verification fields.' })
    }

    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex')

    const verified = crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(String(razorpay_signature)))
    if (!verified) {
      return res.status(400).json({ configured: true, verified: false, error: 'Invalid payment signature.' })
    }

    let method = null
    try {
      const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64')
      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
        headers: { Authorization: authHeader },
      })
      if (payRes.ok) {
        const payData = await payRes.json()
        method = payData?.method || null
      }
    } catch {
      // Optional payment method lookup
    }

    return res.status(200).json({
      configured: true,
      verified: true,
      method,
    })
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Signature verification error' })
  }
}
