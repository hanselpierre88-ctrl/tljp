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

export function generatePOHtml(logo: string, po: POData): string {
  const logoSrc = ensureLogoIsBase64(logo)
  const companyName = 'PT TRIMA LAKSANA JAYA PRATAMA'
  const companyAddress = 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06<br>Desa Ciantra, Kec. Cikarang Selatan, Kab. Bekasi'
  const companyPhone = '021-8982 3556'

  const fmt = (d: string | null) => {
    if (!d) return '-'
    try {
      const dt = new Date(d)
      return `${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}/${dt.getFullYear()}`
    } catch { return d }
  }

  const subtotal = po.qty * po.price
  const ppn = Math.round(subtotal * 0.11)
  const grandTotal = subtotal + ppn

  const emptyRows = Array(Math.max(0, 10 - 1)).fill(0).map(() =>
    `<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`
  ).join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>PO - ${po.po_number}</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; background: #fff; }
  body { font-family: Arial, sans-serif; font-size: 10px; color: #000; }
  @media screen {
    body { background: #e0e0e0; padding: 20px; }
    .page { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; padding: 12mm; box-shadow: 0 2px 12px rgba(0,0,0,0.2); }
  }
  @media print {
    @page { size: A4 portrait; margin: 12mm; }
    body { background: #fff; padding: 0; }
    .page { width: 100%; padding: 0; box-shadow: none; }
  }

  /* Header */
  .header-top { display: flex; align-items: flex-start; margin-bottom: 4px; }
  .logo-box { width: 70px; height: 70px; border: 1px solid #000; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: #1a6fc4; color: #fff; font-size: 9px; font-weight: bold; margin-right: 0; }
  .logo-img { width: 70px; height: 70px; object-fit: contain; }
  .company-center { flex: 1; text-align: center; padding-bottom: 6px; border-bottom: 2px solid #000; }
  .company-name { font-size: 20px; font-weight: bold; line-height: 1.2; }
  .company-addr { font-size: 10px; margin-top: 4px; line-height: 1.5; }

  .doc-title-block { text-align: center; margin: 8px 0 10px 0; }
  .doc-title { font-size: 16px; font-weight: bold; letter-spacing: 1px; }
  .doc-no { font-size: 11px; font-weight: bold; margin-top: 2px; }

  /* Meta info */
  .meta-section { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 10px; }
  .meta-left { width: 55%; line-height: 1.9; }
  .meta-right { width: 40%; line-height: 1.9; }
  .meta-label { font-weight: bold; display: inline-block; width: 90px; vertical-align: top; }
  .meta-addr { display: inline-block; vertical-align: top; max-width: 200px; line-height: 1.4; }

  .detail-intro { font-size: 10px; margin-bottom: 4px; }

  /* Item table */
  .item-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  .item-table th, .item-table td { border: 1px solid #000; padding: 4px 5px; font-size: 10px; text-align: center; vertical-align: middle; }
  .item-table th { background: #f0f0f0; font-weight: bold; }
  .item-table td.left { text-align: left; }
  .item-table tr td { height: 24px; }

  /* Summary */
  .summary-section { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
  .note-block { width: 40%; font-size: 10px; }
  .note-label { font-weight: bold; margin-bottom: 2px; }
  .summary-block { width: 50%; font-size: 10px; }
  .summary-table { border-collapse: collapse; margin-left: auto; }
  .summary-table td { padding: 1px 4px; font-size: 10px; }
  .summary-table td.s-label { font-weight: bold; text-align: left; white-space: nowrap; }
  .summary-table td.s-colon { text-align: center; padding: 1px 6px; }
  .summary-table td.s-val { text-align: right; white-space: nowrap; }

  /* Signature */
  .sig-section { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 8px; }
  .sig-table { border-collapse: collapse; }
  .sig-table th, .sig-table td { border: 1px solid #000; padding: 4px 16px; text-align: center; font-size: 10px; min-width: 100px; height: 28px; }
  .sig-table th { background: #f0f0f0; font-weight: bold; }
  .sig-table-supplier { border-collapse: collapse; }
  .sig-table-supplier th, .sig-table-supplier td { border: 1px solid #000; padding: 4px 30px; text-align: center; font-size: 10px; min-width: 120px; height: 28px; }
  .sig-table-supplier th { background: #f0f0f0; font-weight: bold; }
</style></head><body>
<div class="page">

  <div class="header-top">
    ${logoSrc
      ? `<img src="${logoSrc}" class="logo-img" alt="Logo" />`
      : `<div class="logo-box">LOGO</div>`}
    <div class="company-center">
      <div class="company-name">${companyName}</div>
      <div class="company-addr">${companyAddress}<br>Telp: ${companyPhone}</div>
    </div>
  </div>

  <div class="doc-title-block">
    <div class="doc-title">PURCHASE ORDER</div>
    <div class="doc-no">No. ${po.po_number}</div>
  </div>

  <div class="meta-section">
    <div class="meta-left">
      <div><span class="meta-label">Tanggal</span>: ${fmt(po.created_at)}</div>
      <div><span class="meta-label">Nama</span>: ${po.supplier || '-'}</div>
      <div style="display:flex"><span class="meta-label">Alamat</span><span>: </span><span class="meta-addr">${po.supplierAddress || po.notes || '-'}</span></div>
    </div>
    <div class="meta-right">
      <div><span class="meta-label">Telepon</span>: ${po.supplierPhone || '-'}</div>
      <div><span class="meta-label">Receipt Date</span>: ${fmt(po.receipt_date)}</div>
    </div>
  </div>

  <div class="detail-intro">Detail item sebagai berikut :</div>
  <table class="item-table">
    <thead>
      <tr>
        <th rowspan="2" style="width:4%">NO</th>
        <th rowspan="2" style="width:10%">SKU</th>
        <th rowspan="2" style="width:36%">NAMA ITEM</th>
        <th colspan="2">JUMLAH</th>
        <th colspan="2">SUB TOTAL</th>
      </tr>
      <tr>
        <th style="width:7%">QT.</th>
        <th style="width:7%">UNIT</th>
        <th style="width:13%">SATUAN</th>
        <th style="width:13%">RP.</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>1</td>
        <td class="left">${po.material_id || '-'}</td>
        <td class="left">${po.material_item || '-'}</td>
        <td>${po.qty.toLocaleString('id-ID')}</td>
        <td>PCS</td>
        <td>${po.price.toLocaleString('id-ID')}</td>
        <td>${subtotal.toLocaleString('id-ID')}</td>
      </tr>
      ${emptyRows}
    </tbody>
  </table>

  <div class="summary-section">
    <div class="note-block">
      <div class="note-label">NOTE:</div>
    </div>
    <div class="summary-block">
      <table class="summary-table">
        <tr><td class="s-label">TOTAL</td><td class="s-colon">:</td><td class="s-val">Rp ${subtotal.toLocaleString('id-ID')}</td></tr>
        <tr><td class="s-label">PPN 11%</td><td class="s-colon">:</td><td class="s-val">Rp ${ppn.toLocaleString('id-ID')}</td></tr>
        <tr><td class="s-label">GRAND TOTAL</td><td class="s-colon">:</td><td class="s-val">Rp ${grandTotal.toLocaleString('id-ID')}</td></tr>
      </table>
    </div>
  </div>

  <div class="sig-section">
    <table class="sig-table">
      <thead>
        <tr><th>APPROVAL</th><th>CHECKED</th><th>PIC</th></tr>
      </thead>
      <tbody>
        <tr><td style="height:50px"></td><td></td><td></td></tr>
        <tr><td style="height:24px"></td><td></td><td></td></tr>
      </tbody>
    </table>
    <table class="sig-table-supplier">
      <thead>
        <tr><th>SUPPLIER</th></tr>
      </thead>
      <tbody>
        <tr><td style="height:50px"></td></tr>
        <tr><td style="height:24px"></td></tr>
      </tbody>
    </table>
  </div>

</div>
</body></html>`
}
