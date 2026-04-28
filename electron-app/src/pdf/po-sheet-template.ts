import { ensureLogoIsBase64 } from '../utils/hardcoded-logo'

interface POData {
  po_number: string
  supplier: string
  order_number: string
  spk_no: string
  material_item: string
  material_id: string
  qty: number
  price: number
  total: number
  payment_terms: string
  top_days: number
  status: string
  receipt_date: string | null
  purchase_reason: string
  notes: string
  created_at: string
  supplierAddress?: string
  supplierPhone?: string
}

export function generatePOSheetHtml(logo: string, po: POData): string {
  const logoSrc = ensureLogoIsBase64(logo)
  const companyName = 'PT TRIMA LAKSANA JAYA PRATAMA'
  const companyAddress = 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06, Desa Ciantra, Kec. Cikarang Selatan, Kab. Bekasi | Telp: 021-8982 3556'

  const fmt = (d: string | null) => {
    if (!d) return '-'
    try {
      const dt = new Date(d)
      const day = String(dt.getDate()).padStart(2, '0')
      const month = String(dt.getMonth() + 1).padStart(2, '0')
      const year = dt.getFullYear()
      return `${day}/${month}/${year}`
    } catch { return d }
  }

  const rows = Array(12).fill(0).map((_, i) => {
    if (i === 0) {
      return `<tr>
        <td style="text-align:center">1</td>
        <td style="text-align:left;padding:4px 6px">${po.material_item || '-'}</td>
        <td></td>
        <td></td>
        <td style="text-align:right;padding:4px 6px">${po.qty.toLocaleString('id-ID')}</td>
        <td style="text-align:center">PCS</td>
        <td style="text-align:right;padding:4px 6px">Rp ${po.price.toLocaleString('id-ID')}</td>
        <td style="text-align:left;padding:4px 6px">${po.purchase_reason || ''}</td>
      </tr>`
    }
    return `<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`
  }).join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>PO Sheet - ${po.po_number}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; background: #fff; }
  body { font-family: Arial, sans-serif; font-size: 10px; color: #000; }
  @media screen {
    body { background: #e0e0e0; padding: 20px; }
    .page { width: 297mm; min-height: 210mm; margin: 0 auto; background: #fff; padding: 10mm; box-shadow: 0 2px 12px rgba(0,0,0,0.2); }
  }
  @media print {
    @page { size: A4 landscape; margin: 10mm; }
    body { background: #fff; padding: 0; }
    .page { width: 100%; padding: 0; box-shadow: none; }
  }

  .header-top { display: flex; align-items: flex-start; margin-bottom: 4px; }
  .logo-box { width: 60px; height: 60px; border: 1px solid #000; display: flex; align-items: center; justify-content: center; margin-right: 12px; flex-shrink: 0; background: #1a6fc4; color: #fff; font-size: 9px; font-weight: bold; }
  .logo-img { width: 60px; height: 60px; object-fit: contain; }
  .company-center { flex: 1; text-align: center; }
  .company-name { font-size: 18px; font-weight: bold; }
  .company-addr { font-size: 10px; margin-top: 2px; }
  .divider { border-top: 2px solid #000; margin: 6px 0; }

  .doc-title { text-align: center; font-size: 14px; font-weight: bold; margin: 6px 0 8px 0; letter-spacing: 0.5px; }

  .meta-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 10px; }
  .meta-left { line-height: 1.8; }
  .meta-right { text-align: left; line-height: 1.8; }
  .meta-label { font-weight: bold; display: inline-block; width: 70px; }

  .item-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  .item-table th, .item-table td { border: 1px solid #000; padding: 5px 4px; font-size: 10px; height: 26px; }
  .item-table th { background: #fff; font-weight: bold; text-align: center; }
  .item-table td { text-align: center; }

  .sig-section { display: flex; justify-content: flex-end; }
  .sig-table { border-collapse: collapse; }
  .sig-table th, .sig-table td { border: 1px solid #000; padding: 4px 20px; text-align: center; font-size: 10px; height: 30px; min-width: 120px; }
  .sig-table th { background: #fff; font-weight: bold; }
</style></head><body>
<div class="page">
  <div class="header-top">
    ${logoSrc
      ? `<img src="${logoSrc}" class="logo-img" alt="Logo" />`
      : `<div class="logo-box">LOGO</div>`}
    <div class="company-center">
      <div class="company-name">${companyName}</div>
      <div class="company-addr">${companyAddress}</div>
    </div>
  </div>
  <div class="divider"></div>

  <div class="doc-title">PURCHASE REQUISITION</div>

  <div class="meta-row">
    <div class="meta-left">
      <div><span class="meta-label">PO Number</span>: ${po.po_number}</div>
      <div><span class="meta-label">PO Date</span>: ${fmt(po.created_at)}</div>
      <div><span class="meta-label">Supplier</span>: ${po.supplier || '-'}</div>
      <div><span class="meta-label">Address</span>: ${po.supplierAddress || '-'}</div>
    </div>
    <div class="meta-right">
      <div><span class="meta-label">PIC</span>: System Administrator</div>
      <div><span class="meta-label">Status</span>: ${po.status}</div>
      <div><span class="meta-label">Page</span>: 1</div>
    </div>
  </div>

  <table class="item-table">
    <thead>
      <tr>
        <th style="width:4%">No</th>
        <th style="width:28%">Item</th>
        <th style="width:10%">Quality</th>
        <th style="width:10%">Score</th>
        <th style="width:8%">Qty</th>
        <th style="width:6%">Unit</th>
        <th style="width:14%">Harga Satuan</th>
        <th style="width:20%">Keterangan</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <div class="sig-section">
    <table class="sig-table">
      <thead>
        <tr>
          <th>Prepare</th>
          <th>Check</th>
          <th>Approve</th>
        </tr>
      </thead>
      <tbody>
        <tr><td style="height:50px"></td><td></td><td></td></tr>
        <tr><td style="height:24px"></td><td></td><td></td></tr>
      </tbody>
    </table>
  </div>
</div>
</body></html>`
}
