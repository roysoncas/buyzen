import { formatDateTime } from './formatters'

function fmtRs(val) {
  const n = Number(val || 0)
  return `Rs. ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Generates and downloads a clean PDF Tax Invoice (when GST registered)
 * or Non-GST Order Receipt (when not GST registered) from an immutable `public.invoices` snapshot.
 * Dynamically imports jsPDF so the main bundle stays lean.
 */
export async function downloadInvoicePdf(invoice) {
  if (!invoice) throw new Error('Invoice record is required.')
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })

  const seller = invoice.seller_snapshot || {}
  const buyer = invoice.buyer_snapshot || {}
  const billing = buyer.billing_address || buyer.shipping_address || {}
  const items = Array.isArray(invoice.items_snapshot) ? invoice.items_snapshot : []
  const payment = invoice.payment_snapshot || {}

  const margin = 40
  let y = 46

  // Header Banner
  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, 595, 92, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(seller.legal_business_name || seller.store_name || 'BUYZEN', margin, 38)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  const docHeading = invoice.is_gst_invoice ? 'TAX INVOICE (GST)' : 'ORDER RECEIPT (NON-GST)'
  doc.text(docHeading, 555, 36, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(invoice.invoice_number || 'PENDING', 555, 52, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(`Issued: ${formatDateTime(invoice.issued_at || invoice.created_at)}`, 555, 68, { align: 'right' })

  if (seller.business_address) {
    doc.text(String(seller.business_address).slice(0, 85), margin, 56)
  }
  const sellerMeta = [
    invoice.is_gst_invoice && seller.gstin ? `GSTIN: ${seller.gstin}` : 'Non-GST Registered Seller',
    seller.registered_state ? `State: ${seller.registered_state}${seller.state_code ? ` (${seller.state_code})` : ''}` : null,
    seller.support_email || null,
  ]
    .filter(Boolean)
    .join('  |  ')
  doc.text(sellerMeta, margin, 72)

  // Buyer & Payment Metadata
  y = 116
  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Billed To:', margin, y)
  doc.text('Payment & Order Info:', 330, y)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  y += 15
  doc.text(String(buyer.full_name || billing.recipient_name || 'Customer'), margin, y)
  doc.text(`Status: ${String(payment.status || invoice.status || '').toUpperCase()}`, 330, y)
  y += 13
  if (billing.address_line1) {
    doc.text(`${billing.address_line1}${billing.address_line2 ? ', ' + billing.address_line2 : ''}`.slice(0, 52), margin, y)
  }
  doc.text(`Method: ${String(payment.payment_method || 'Razorpay').toUpperCase()}`, 330, y)
  y += 13
  doc.text(`${billing.city || ''}, ${billing.state || ''} - ${billing.pincode || ''}`, margin, y)
  if (payment.provider_payment_id) {
    doc.text(`Txn ID: ${payment.provider_payment_id}`, 330, y)
  }
  y += 13
  if (buyer.email) doc.text(`Email: ${buyer.email}`, margin, y)
  if (buyer.phone || billing.phone) doc.text(`Phone: ${buyer.phone || billing.phone}`, 330, y)

  // Table Header
  y += 26
  doc.setFillColor(241, 245, 249)
  doc.rect(margin, y - 12, 515, 20, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.text('Item & HSN', margin + 6, y)
  doc.text('Qty', 280, y, { align: 'right' })
  doc.text('Unit Price', 355, y, { align: 'right' })
  doc.text(invoice.is_gst_invoice ? 'Tax (GST)' : 'Tax', 445, y, { align: 'right' })
  doc.text('Line Total', 549, y, { align: 'right' })

  y += 16
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)

  for (const item of items) {
    if (y > 700) {
      doc.addPage()
      y = 50
    }
    const taxSnap = item.tax_rate_snapshot || {}
    const hsn = taxSnap.hsn_sac_code ? ` [HSN: ${taxSnap.hsn_sac_code}]` : ''
    const title = `${item.product_name || 'Product'}${item.variant?.variant_name ? ' (' + item.variant.variant_name + ')' : ''}${hsn}`
    const itemTax = Number(item.cgst_amount || 0) + Number(item.sgst_amount || 0) + Number(item.igst_amount || 0)

    doc.text(title.slice(0, 48), margin + 6, y)
    doc.text(String(item.quantity || 1), 280, y, { align: 'right' })
    doc.text(fmtRs(item.unit_price), 355, y, { align: 'right' })
    doc.text(invoice.is_gst_invoice ? `${fmtRs(itemTax)} (${taxSnap.gst_rate || 0}%)` : 'Rs. 0.00', 445, y, { align: 'right' })
    doc.text(fmtRs(item.line_total), 549, y, { align: 'right' })

    doc.setDrawColor(226, 232, 240)
    doc.line(margin, y + 6, 555, y + 6)
    y += 20
  }

  // Totals Summary Box
  y += 10
  const sumX = 340
  const valX = 549
  const addRow = (label, value, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(bold ? 10.5 : 9)
    doc.text(label, sumX, y)
    doc.text(value, valX, y, { align: 'right' })
    y += bold ? 18 : 14
  }

  addRow('Subtotal', fmtRs(invoice.subtotal))
  if (Number(invoice.discount_total) > 0) addRow('Coupon / Discount', `-${fmtRs(invoice.discount_total)}`)
  if (invoice.is_gst_invoice) {
    addRow('Taxable Value', fmtRs(invoice.taxable_amount))
    if (Number(invoice.cgst_total) > 0) addRow('CGST', fmtRs(invoice.cgst_total))
    if (Number(invoice.sgst_total) > 0) addRow('SGST', fmtRs(invoice.sgst_total))
    if (Number(invoice.igst_total) > 0) addRow('IGST', fmtRs(invoice.igst_total))
  }
  addRow('Shipping', fmtRs(invoice.shipping_charge))
  if (Number(invoice.shipping_tax_amount) > 0) addRow('Shipping GST', fmtRs(invoice.shipping_tax_amount))

  doc.setDrawColor(15, 23, 42)
  doc.line(sumX, y - 6, valX, y - 6)
  addRow('Grand Total (INR)', fmtRs(invoice.grand_total), true)

  // Footer
  y += 18
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(100, 116, 139)
  const footerNote =
    seller.invoice_footer_note ||
    (invoice.is_gst_invoice
      ? 'This is a computer-generated GST Tax Invoice from BUYZEN.'
      : 'This is a computer-generated Non-GST Order Receipt from BUYZEN (not a GST tax invoice).')
  doc.text(footerNote, margin, Math.min(790, y))

  doc.save(`${invoice.invoice_number || 'BUYZEN-Invoice'}.pdf`)
}

export function openPrintableInvoiceWindow(invoice) {
  if (!invoice || typeof window === 'undefined') return
  const seller = invoice.seller_snapshot || {}
  const buyer = invoice.buyer_snapshot || {}
  const billing = buyer.billing_address || buyer.shipping_address || {}
  const items = Array.isArray(invoice.items_snapshot) ? invoice.items_snapshot : []
  const payment = invoice.payment_snapshot || {}
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

  const rowsHtml = items
    .map((it) => {
      const taxSnap = it.tax_rate_snapshot || {}
      const taxAmt = Number(it.cgst_amount || 0) + Number(it.sgst_amount || 0) + Number(it.igst_amount || 0)
      return `<tr>
        <td><strong>${esc(it.product_name)}</strong>${it.variant?.variant_name ? ` (${esc(it.variant.variant_name)})` : ''}${taxSnap.hsn_sac_code ? `<br/><small>HSN: ${esc(taxSnap.hsn_sac_code)}</small>` : ''}</td>
        <td style="text-align:right">${esc(it.quantity)}</td>
        <td style="text-align:right">${esc(fmtRs(it.unit_price))}</td>
        <td style="text-align:right">${invoice.is_gst_invoice ? `${esc(fmtRs(taxAmt))} (${esc(taxSnap.gst_rate || 0)}%)` : 'Rs. 0.00'}</td>
        <td style="text-align:right"><strong>${esc(fmtRs(it.line_total))}</strong></td>
      </tr>`
    })
    .join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(invoice.invoice_number)}</title>
    <style>
      body { font-family: Inter, Arial, sans-serif; color: #0f172a; max-width: 820px; margin: 24px auto; padding: 24px; }
      .hdr { display:flex; justify-content:space-between; border-bottom: 2px solid #0f172a; padding-bottom: 14px; }
      table { width:100%; border-collapse:collapse; margin-top: 20px; font-size: 13px; }
      th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 6px; text-align:left; }
      th { background:#f8fafc; font-size: 11px; text-transform: uppercase; }
      .totals { margin-left: auto; width: 300px; margin-top: 16px; font-size: 13px; }
      .totals div { display:flex; justify-content:space-between; padding: 4px 0; }
      .grand { border-top: 2px solid #0f172a; font-weight: 800; font-size: 15px; padding-top: 8px !important; }
      @media print { .no-print { display:none; } }
    </style></head><body>
    <div class="no-print" style="text-align:right;margin-bottom:12px;">
      <button onclick="window.print()" style="padding:8px 14px;background:#2563eb;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:700;">Print / Save as PDF</button>
    </div>
    <div class="hdr">
      <div>
        <h1 style="margin:0;font-size:20px;">${esc(seller.legal_business_name || seller.store_name || 'BUYZEN')}</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#475569;">${esc(seller.business_address || '')}</p>
        <p style="margin:2px 0 0;font-size:12px;color:#475569;">${invoice.is_gst_invoice && seller.gstin ? `GSTIN: ${esc(seller.gstin)}` : 'Non-GST Registered Seller'}${seller.registered_state ? ` · ${esc(seller.registered_state)}` : ''}</p>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;font-weight:700;color:#2563eb;">${invoice.is_gst_invoice ? 'TAX INVOICE (GST)' : 'ORDER RECEIPT (NON-GST)'}</div>
        <div style="font-size:16px;font-weight:800;font-family:monospace;">${esc(invoice.invoice_number)}</div>
        <div style="font-size:11px;color:#64748b;">Issued: ${esc(formatDateTime(invoice.issued_at || invoice.created_at))}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-top:16px;font-size:12px;">
      <div>
        <strong>Billed To:</strong><br/>
        ${esc(buyer.full_name || billing.recipient_name || 'Customer')}<br/>
        ${esc(billing.address_line1 || '')} ${esc(billing.address_line2 || '')}<br/>
        ${esc(billing.city || '')}, ${esc(billing.state || '')} — ${esc(billing.pincode || '')}<br/>
        ${esc(buyer.email || '')} ${buyer.phone || billing.phone ? `· ${esc(buyer.phone || billing.phone)}` : ''}
      </div>
      <div style="text-align:right;">
        <strong>Payment Summary:</strong><br/>
        Method: ${esc(String(payment.payment_method || 'Razorpay').toUpperCase())}<br/>
        Status: ${esc(String(payment.status || invoice.status || '').toUpperCase())}<br/>
        ${payment.provider_payment_id ? `Txn ID: <code>${esc(payment.provider_payment_id)}</code>` : ''}
      </div>
    </div>
    <table><thead><tr><th>Item &amp; HSN</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Tax</th><th style="text-align:right">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
    <div class="totals">
      <div><span>Subtotal</span><span>${esc(fmtRs(invoice.subtotal))}</span></div>
      ${Number(invoice.discount_total) > 0 ? `<div><span>Discount</span><span>-${esc(fmtRs(invoice.discount_total))}</span></div>` : ''}
      ${invoice.is_gst_invoice ? `<div><span>Taxable Value</span><span>${esc(fmtRs(invoice.taxable_amount))}</span></div>` : ''}
      ${Number(invoice.cgst_total) > 0 ? `<div><span>CGST</span><span>${esc(fmtRs(invoice.cgst_total))}</span></div>` : ''}
      ${Number(invoice.sgst_total) > 0 ? `<div><span>SGST</span><span>${esc(fmtRs(invoice.sgst_total))}</span></div>` : ''}
      ${Number(invoice.igst_total) > 0 ? `<div><span>IGST</span><span>${esc(fmtRs(invoice.igst_total))}</span></div>` : ''}
      <div><span>Shipping</span><span>${esc(fmtRs(invoice.shipping_charge))}</span></div>
      ${Number(invoice.shipping_tax_amount) > 0 ? `<div><span>Shipping GST</span><span>${esc(fmtRs(invoice.shipping_tax_amount))}</span></div>` : ''}
      <div class="grand"><span>Grand Total</span><span>${esc(fmtRs(invoice.grand_total))}</span></div>
    </div>
    <p style="margin-top:28px;font-size:11px;color:#64748b;">${esc(seller.invoice_footer_note || (invoice.is_gst_invoice ? 'Computer-generated GST Tax Invoice.' : 'Computer-generated Non-GST Order Receipt (not a GST tax invoice).'))}</p>
  </body></html>`

  const win = window.open('', '_blank', 'noopener,noreferrer')
  if (win) {
    win.document.write(html)
    win.document.close()
  }
}
