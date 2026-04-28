/**
 * Quotation PDF Template - A4 format
 * Clean single-page A4 layout
 */

interface QuotationItem {
  no?: string | number
  description?: string
  qty?: string | number
  uom?: string
  unitPrice?: string | number
  amount?: string | number
}

interface QuotationData {
  quoteNo?: string
  quoteDate?: string
  customerName?: string
  customerAddress?: string
  attnTo?: string
  contact?: string
  items?: QuotationItem[]
  discountPercent?: string | number
  taxPercent?: string | number
  remarks?: string[]
}

interface Company {
  companyName?: string
  address?: string
  phone?: string
  picPurchasingName?: string
}

interface GenerateA4Params {
  logoBase64: string
  company: Company
  qData: QuotationData
  signatureImage?: string
  signatureName?: string
  signatureTitle?: string
  so?: { soNo?: string } | null
}

export function generateQuotationA4Html({
  logoBase64,
  company,
  qData,
  signatureImage = '',
  signatureName = 'M. Alauddin',
  signatureTitle = 'Direktur Utama',
  so = null,
}: GenerateA4Params): string {
  const formatDateLong = (dateStr: string): string => {
    if (!dateStr) return ''
    try {
      const d = new Date(dateStr)
      const months = ['January','February','March','April','May','June','July','August','September','October','November','December']
      return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
    } catch { return dateStr }
  }

  const companyName = company.companyName || 'PT. TRIMA LAKSANA JAYA PRATAMA'
  const companyAddress = company.address || 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi'
  const companyPhone = company.phone || '021 8982 3556'
  const quoteNo = qData.quoteNo || `QUO-${so?.soNo || Date.now()}`
  const quoteDate = formatDateLong(qData.quoteDate || new Date().toISOString())

  const items = qData.items || []
  const subtotal = items.reduce((s, it) => s + Number(it.amount || 0), 0)
  const discountPct = Number(qData.discountPercent || 0)
  const discount = subtotal * discountPct / 100
  const afterDiscount = subtotal - discount
  const taxPct = Number(qData.taxPercent || 11)
  const tax = afterDiscount * taxPct / 100
  const total = afterDiscount + tax

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Quotation ${quoteNo}</title>
  <style>
    @page { size: A4 portrait; margin: 20mm 20mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background: #e0e0e0; }

    /* Screen preview: simulate A4 page */
    @media screen {
      body { padding: 20px; }
      .page { 
        width: 210mm; 
        min-height: 297mm; 
        margin: 0 auto; 
        background: #fff; 
        padding: 20mm; 
        box-shadow: 0 2px 12px rgba(0,0,0,0.2);
      }
    }
    /* Print: no wrapper styling needed */
    @media print {
      body { background: #fff; }
      .page { width: 100%; padding: 0; box-shadow: none; margin: 0; }
    }

    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #333; padding-bottom: 14px; margin-bottom: 20px; }
    .company-name { font-size: 17px; font-weight: bold; margin-bottom: 6px; }
    .company-info { font-size: 11px; line-height: 1.7; color: #444; }
    .header-right { text-align: right; }
    .logo { width: 90px; height: auto; margin-bottom: 10px; }
    .doc-title { font-size: 24px; font-weight: bold; color: #1a1a1a; letter-spacing: 2px; }
    .doc-meta { font-size: 11px; margin-top: 8px; line-height: 2; }
    .doc-meta span { font-weight: bold; }

    .recipient { margin-bottom: 18px; }
    .recipient-name { font-size: 13px; font-weight: bold; margin-bottom: 3px; }
    .recipient-info { font-size: 11px; color: #444; line-height: 1.7; }

    .recipient-row { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; }
    .doc-meta { font-size: 11px; line-height: 2; text-align: right; }
    .doc-meta span { font-weight: bold; }

    .intro { font-size: 12px; margin-bottom: 14px; line-height: 1.8; } width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 16px; }
    table.items colgroup col:nth-child(1) { width: 5%; }
    table.items colgroup col:nth-child(2) { width: 42%; }
    table.items colgroup col:nth-child(3) { width: 10%; }
    table.items colgroup col:nth-child(4) { width: 8%; }
    table.items colgroup col:nth-child(5) { width: 17%; }
    table.items colgroup col:nth-child(6) { width: 18%; }
    table.items thead tr { background: #2c2c2c; color: #fff; }
    table.items th { padding: 9px 8px; font-size: 11px; font-weight: bold; }
    table.items th:nth-child(n+3) { text-align: right; }
    table.items td { padding: 8px 8px; font-size: 11px; border-bottom: 1px solid #e0e0e0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    table.items td:nth-child(n+3) { text-align: right; }
    table.items tbody tr:nth-child(even) { background: #f9f9f9; }

    .summary { display: flex; justify-content: flex-end; margin-bottom: 24px; }
    .summary-table { border-collapse: collapse; width: 280px; }
    .summary-table td { padding: 6px 10px; font-size: 11px; text-align: right; }
    .summary-table td:first-child { text-align: left; font-weight: bold; }
    .summary-table .total-row { font-weight: bold; border-top: 1.5px solid #333; font-size: 12px; }
    .summary-table .discount-row { color: #c00; }

    .remarks { margin-bottom: 28px; }
    .remarks-title { font-weight: bold; font-size: 11px; margin-bottom: 6px; }
    .remarks ul { padding-left: 18px; font-size: 11px; line-height: 2; }

    .footer { display: flex; justify-content: flex-end; margin-top: 16px; }
    .sig-block { text-align: center; width: 220px; }
    .sig-company { font-weight: bold; font-size: 12px; margin-bottom: 8px; }
    .sig-img { max-width: 150px; max-height: 65px; object-fit: contain; display: block; margin: 0 auto 6px; }
    .sig-line { border-top: 1px solid #333; padding-top: 6px; margin-top: 6px; }
    .sig-name { font-weight: bold; font-size: 12px; }
    .sig-title { font-size: 11px; color: #555; margin-top: 2px; }
  </style>
</head>
<body>
  <div class="page">
  <div class="header">
    <div>
      <div class="company-name">${companyName}</div>
      <div class="company-info">${companyAddress}<br>Tel: ${companyPhone}</div>
    </div>
    <div class="header-right">
      ${logoBase64 ? `<img src="${logoBase64}" class="logo" alt="Logo" />` : ''}
    </div>
  </div>

  <div class="recipient-row">
    <div class="recipient">
      <div class="recipient-name">${qData.customerName || ''}</div>
      ${(qData.customerAddress || '').split('\n').map(l => `<div class="recipient-info">${l}</div>`).join('')}
      ${qData.attnTo ? `<div class="recipient-info"><b>Attn.:</b> ${qData.attnTo}</div>` : ''}
      ${qData.contact ? `<div class="recipient-info"><b>Contact:</b> ${qData.contact}</div>` : ''}
    </div>
    <div style="text-align:right;">
      <div class="doc-title">QUOTATION</div>
      <div class="doc-meta" style="margin-top:8px;">
        <div><span>No.:</span> ${quoteNo}</div>
        <div><span>Date:</span> ${quoteDate}</div>
      </div>
    </div>
  </div>

  <div class="intro">
    Dear Sir/Madam,<br>
    Thank you for your inquiry. We are pleased to offer the following:
  </div>

  <table class="items">
    <colgroup><col/><col/><col/><col/><col/><col/></colgroup>
    <thead>
      <tr>
        <th>NO</th><th style="text-align:left;">DESCRIPTION</th>
        <th>QTY</th><th>UoM</th><th>UNIT PRICE</th><th>AMOUNT</th>
      </tr>
    </thead>
    <tbody>
      ${items.map((it, i) => `
        <tr>
          <td>${i + 1}</td>
          <td style="text-align:left;">${it.description || ''}</td>
          <td>${Number(it.qty || 0).toLocaleString('id-ID')}</td>
          <td>${it.uom || 'Pcs'}</td>
          <td>Rp ${Number(it.unitPrice || 0).toLocaleString('id-ID')}</td>
          <td>Rp ${Number(it.amount || 0).toLocaleString('id-ID')}</td>
        </tr>
      `).join('')}
      ${items.length < 8 ? Array(8 - items.length).fill(0).map(() => `<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>`).join('') : ''}
    </tbody>
  </table>

  <div class="summary">
    <table class="summary-table">
      <tr><td>Sub Total</td><td>Rp ${subtotal.toLocaleString('id-ID', { minimumFractionDigits: 2 })}</td></tr>
      ${discountPct > 0 ? `<tr class="discount-row"><td>Discount (${discountPct}%)</td><td>- Rp ${discount.toLocaleString('id-ID', { minimumFractionDigits: 2 })}</td></tr>` : ''}
      <tr><td>Tax (${taxPct}%)</td><td>Rp ${tax.toLocaleString('id-ID', { minimumFractionDigits: 2 })}</td></tr>
      <tr class="total-row"><td>TOTAL</td><td>Rp ${total.toLocaleString('id-ID', { minimumFractionDigits: 2 })}</td></tr>
    </table>
  </div>

  ${(qData.remarks || []).length > 0 ? `
  <div class="remarks">
    <div class="remarks-title">Remarks:</div>
    <ul>${(qData.remarks || []).map(r => `<li>${r}</li>`).join('')}</ul>
  </div>` : ''}

  <div class="footer">
    <div class="sig-block">
      <div class="sig-company">${companyName}</div>
      ${signatureImage ? `<img src="${signatureImage}" class="sig-img" alt="Signature" />` : '<div style="height:50px;"></div>'}
      <div class="sig-line">
        <div class="sig-name">${signatureName}</div>
        <div class="sig-title">${signatureTitle}</div>
      </div>
    </div>
  </div>
  </div>
</body>
</html>`
}
