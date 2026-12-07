import {
  applyStrictCors,
  getSupabaseAdmin,
  requireAuthenticatedUser,
} from './_lib/server.js'

/**
 * GET /api/invoice-url?invoiceId=<uuid>
 * Returns a short-lived signed URL for a private invoice PDF stored in Supabase Storage `invoices`
 * after verifying customer ownership or authorized staff permission.
 */
export default async function handler(req, res) {
  if (!applyStrictCors(req, res)) return
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) {
    return res.status(503).json({ error: 'Backend storage signing not configured.' })
  }

  try {
    const user = await requireAuthenticatedUser(req, supabaseAdmin)
    const invoiceId = String(req.query?.invoiceId || '').trim()
    if (!invoiceId) {
      return res.status(400).json({ error: 'invoiceId is required.' })
    }

    const { data: inv, error: invErr } = await supabaseAdmin
      .from('invoices')
      .select('id, customer_id, invoice_number, pdf_storage_path')
      .eq('id', invoiceId)
      .maybeSingle()

    if (invErr) throw invErr
    if (!inv) return res.status(404).json({ error: 'Invoice not found.' })

    if (inv.customer_id !== user.id) {
      const { data: staff } = await supabaseAdmin
        .from('staff_members')
        .select('role_code, is_active')
        .eq('user_id', user.id)
        .maybeSingle()
      if (!staff?.is_active) {
        return res.status(403).json({ error: 'Forbidden: you do not have access to this invoice.' })
      }
    }

    if (!inv.pdf_storage_path) {
      return res.status(200).json({ stored: false, invoiceNumber: inv.invoice_number })
    }

    const { data: signed, error: signErr } = await supabaseAdmin.storage
      .from('invoices')
      .createSignedUrl(inv.pdf_storage_path, 300)

    if (signErr) throw signErr
    return res.status(200).json({
      stored: true,
      signedUrl: signed.signedUrl,
      invoiceNumber: inv.invoice_number,
    })
  } catch (err) {
    return res.status(err.status || 500).json({ error: err?.message || 'Could not sign invoice URL.' })
  }
}
