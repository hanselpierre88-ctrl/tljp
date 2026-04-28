import { ensureLogoIsBase64 } from '../utils/hardcoded-logo';

export function generateInvoiceHtml({
  logo,
  company,
  inv,
  customerAddress = '',
  customerNpwp = '',
  soSpecNote = '',
  productMap = {},
  productCodeMap = {}, // Map untuk kode item
  templateType = 'template1', // 'template1', 'template2', 'template3', or 'template4'
  hideSO = false // Parameter untuk hide kolom SO (khusus trucking)
}: any): string {
  try {
    // Ensure logo is base64 string, fallback ke hardcoded logo
    const logoSrc = ensureLogoIsBase64(logo);
    // Jika template2, template3, atau template4 dipilih, gunakan template yang sesuai
    if (templateType === 'template2') {
      return generateInvoiceHtmlTemplate2({
        logo,
        company,
        inv,
        customerAddress,
        customerNpwp,
        soSpecNote,
        productMap,
        productCodeMap,
        hideSO
      });
    }

    if (templateType === 'template3') {
      return generateInvoiceHtmlTemplate3({
        logo,
        company,
        inv,
        customerAddress,
        customerNpwp,
        soSpecNote,
        productMap,
        productCodeMap,
        hideSO
      });
    }

    if (templateType === 'template4') {
      return generateInvoiceHtmlTemplate4({
        logo,
        company,
        inv,
        customerAddress,
        customerNpwp,
        soSpecNote,
        productMap,
        productCodeMap,
        hideSO
      });
    }

    // Default: template1 (template yang sudah ada)

    // Safety check for inv
    if (!inv) {
      return '<div>Error: Invoice data is missing</div>';
    }

    const bom = inv.bom || {};
    const lines = inv.lines || [];

  const subtotal = bom.subtotal ||
    lines.reduce((s: number, l: any) => s + Number(l.qty || 0) * Number(l.price || 0), 0);

  const total = bom.total || subtotal;

  const tax = bom.tax || 0;
  const discount = bom.discount || 0;

  // Hitung tanggal jatuh tempo dari createdAt + topDays
  let tanggalJt = bom.tanggalJt || '';
  if (!tanggalJt && inv.createdAt) {
    const createdDate = new Date(inv.createdAt);
    const topDays = bom.topDays || 30; // Default 30 hari jika tidak ada
    const dueDate = new Date(createdDate);
    dueDate.setDate(dueDate.getDate() + topDays);
    tanggalJt = dueDate.toISOString();
  }

  const dpPo = bom.dpPo || 0;
  const tunai = bom.tunai || 0;
  const kredit = bom.kredit || 0;

  // Hitung persentase potongan
  const discountPercent = subtotal > 0 ? (discount / subtotal) * 100 : 0;

  // Format tanggal jatuh tempo (dd/mm/yyyy)
  const formattedTanggalJt = tanggalJt ? (() => {
    const date = new Date(tanggalJt);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  })() : '';

  // Ambil nomor SO customer (bisa string atau array)
  const soNo = bom.soNo || inv.soNo || '';
  const soNoList = Array.isArray(soNo) ? soNo : (soNo ? [soNo] : []);

  // Split customer address menjadi 3 baris (sama seperti di surat jalan)
  let customerAddressLine1 = '';
  let customerAddressLine2 = '';
  let customerAddressLine3 = '';

  if (customerAddress) {
    // Cek panjang alamat
    const isLongAddress = customerAddress.length > 30;
    const isVeryLongAddress = customerAddress.length > 50;

    // Cari posisi split yang tepat
    const kabupatenIndex = customerAddress.toLowerCase().indexOf('kabupaten');
    const lastCommaIndex = customerAddress.lastIndexOf(',');
    const words = customerAddress.split(/\s+/);

    if (isVeryLongAddress && words.length > 10) {
      // Alamat sangat panjang - bagi jadi 3 baris
      const thirdPoint = Math.ceil(words.length / 3);
      const twoThirdPoint = Math.ceil(words.length * 2 / 3);
      customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
      customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
      customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
    } else if (kabupatenIndex !== -1) {
      // Split di "Kabupaten" - baris 1 sampai sebelum "Kabupaten", baris 2 dari "Kabupaten"
      customerAddressLine1 = customerAddress.substring(0, kabupatenIndex).trim();
      const afterKabupaten = customerAddress.substring(kabupatenIndex).trim();
      // Jika setelah kabupaten masih panjang, bagi lagi
      if (afterKabupaten.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterKabupaten.length / 2);
        const spaceIndex = afterKabupaten.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterKabupaten.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterKabupaten.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterKabupaten;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterKabupaten;
        customerAddressLine3 = '';
      }
    } else if (lastCommaIndex !== -1 && (lastCommaIndex > customerAddress.length * 0.3 || isLongAddress)) {
      // Split di koma terakhir
      customerAddressLine1 = customerAddress.substring(0, lastCommaIndex).trim();
      const afterComma = customerAddress.substring(lastCommaIndex + 1).trim();
      // Jika setelah koma masih panjang, bagi lagi
      if (afterComma.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterComma.length / 2);
        const spaceIndex = afterComma.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterComma.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterComma.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterComma;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterComma;
        customerAddressLine3 = '';
      }
    } else if (isLongAddress) {
      // Alamat panjang - split di tengah atau jadi 3 baris
      if (words.length > 10 && isVeryLongAddress) {
        const thirdPoint = Math.ceil(words.length / 3);
        const twoThirdPoint = Math.ceil(words.length * 2 / 3);
        customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
        customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
        customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
      } else if (words.length > 6) {
        const midPoint = Math.ceil(words.length / 2);
        customerAddressLine1 = words.slice(0, midPoint).join(' ');
        customerAddressLine2 = words.slice(midPoint).join(' ');
        customerAddressLine3 = '';
      } else {
        const midPoint = Math.ceil(customerAddress.length / 2);
        const spaceIndex = customerAddress.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine1 = customerAddress.substring(0, spaceIndex).trim();
          customerAddressLine2 = customerAddress.substring(spaceIndex).trim();
          customerAddressLine3 = '';
        } else {
          customerAddressLine1 = customerAddress.substring(0, midPoint).trim();
          customerAddressLine2 = customerAddress.substring(midPoint).trim();
          customerAddressLine3 = '';
        }
      }
    } else {
      // Alamat pendek, semua di baris 1
      customerAddressLine1 = customerAddress;
      customerAddressLine2 = '';
      customerAddressLine3 = '';
    }

    // Validasi final: pastikan semua bagian alamat ada
    const combinedAddress = (customerAddressLine1 + ' ' + customerAddressLine2 + ' ' + customerAddressLine3).trim().replace(/\s+/g, ' ');
    const normalizedFull = customerAddress.replace(/\s+/g, ' ').trim();
    if (combinedAddress.length < normalizedFull.length * 0.95) {
      // Jika ada yang hilang lebih dari 5%, gunakan alamat lengkap di baris 1
      customerAddressLine1 = customerAddress;
      customerAddressLine2 = '';
      customerAddressLine3 = '';
    }
  }

  // Split company address menjadi 3 baris (sama seperti customer address)
  const companyFullAddress = company.address || '';
  let companyAddressLine1 = '';
  let companyAddressLine2 = '';
  let companyAddressLine3 = '';

  if (companyFullAddress) {
    // Cek panjang alamat
    const isLongAddress = companyFullAddress.length > 30;
    const isVeryLongAddress = companyFullAddress.length > 50;

    // Cari posisi split yang tepat
    const kabupatenIndex = companyFullAddress.toLowerCase().indexOf('kabupaten');
    const lastCommaIndex = companyFullAddress.lastIndexOf(',');
    const words = companyFullAddress.split(/\s+/);

    if (isVeryLongAddress && words.length > 10) {
      // Alamat sangat panjang - bagi jadi 3 baris
      const thirdPoint = Math.ceil(words.length / 3);
      const twoThirdPoint = Math.ceil(words.length * 2 / 3);
      companyAddressLine1 = words.slice(0, thirdPoint).join(' ');
      companyAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
      companyAddressLine3 = words.slice(twoThirdPoint).join(' ');
    } else if (kabupatenIndex !== -1) {
      // Split di "Kabupaten" - baris 1 sampai sebelum "Kabupaten", baris 2 dari "Kabupaten"
      companyAddressLine1 = companyFullAddress.substring(0, kabupatenIndex).trim();
      const afterKabupaten = companyFullAddress.substring(kabupatenIndex).trim();
      // Jika setelah kabupaten masih panjang, bagi lagi
      if (afterKabupaten.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterKabupaten.length / 2);
        const spaceIndex = afterKabupaten.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          companyAddressLine2 = afterKabupaten.substring(0, spaceIndex).trim();
          companyAddressLine3 = afterKabupaten.substring(spaceIndex).trim();
        } else {
          companyAddressLine2 = afterKabupaten;
          companyAddressLine3 = '';
        }
      } else {
        companyAddressLine2 = afterKabupaten;
        companyAddressLine3 = '';
      }
    } else if (lastCommaIndex !== -1 && (lastCommaIndex > companyFullAddress.length * 0.3 || isLongAddress)) {
      // Split di koma terakhir
      companyAddressLine1 = companyFullAddress.substring(0, lastCommaIndex).trim();
      const afterComma = companyFullAddress.substring(lastCommaIndex + 1).trim();
      // Jika setelah koma masih panjang, bagi lagi
      if (afterComma.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterComma.length / 2);
        const spaceIndex = afterComma.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          companyAddressLine2 = afterComma.substring(0, spaceIndex).trim();
          companyAddressLine3 = afterComma.substring(spaceIndex).trim();
        } else {
          companyAddressLine2 = afterComma;
          companyAddressLine3 = '';
        }
      } else {
        companyAddressLine2 = afterComma;
        companyAddressLine3 = '';
      }
    } else if (isLongAddress) {
      // Alamat panjang - split di tengah atau jadi 3 baris
      if (words.length > 10 && isVeryLongAddress) {
        const thirdPoint = Math.ceil(words.length / 3);
        const twoThirdPoint = Math.ceil(words.length * 2 / 3);
        companyAddressLine1 = words.slice(0, thirdPoint).join(' ');
        companyAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
        companyAddressLine3 = words.slice(twoThirdPoint).join(' ');
      } else if (words.length > 6) {
        const midPoint = Math.ceil(words.length / 2);
        companyAddressLine1 = words.slice(0, midPoint).join(' ');
        companyAddressLine2 = words.slice(midPoint).join(' ');
        companyAddressLine3 = '';
      } else {
        const midPoint = Math.ceil(companyFullAddress.length / 2);
        const spaceIndex = companyFullAddress.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          companyAddressLine1 = companyFullAddress.substring(0, spaceIndex).trim();
          companyAddressLine2 = companyFullAddress.substring(spaceIndex).trim();
          companyAddressLine3 = '';
        } else {
          companyAddressLine1 = companyFullAddress.substring(0, midPoint).trim();
          companyAddressLine2 = companyFullAddress.substring(midPoint).trim();
          companyAddressLine3 = '';
        }
      }
    } else {
      // Alamat pendek, semua di baris 1
      companyAddressLine1 = companyFullAddress;
      companyAddressLine2 = '';
      companyAddressLine3 = '';
    }

    // Validasi final: pastikan semua bagian alamat ada
    const combinedAddress = (companyAddressLine1 + ' ' + companyAddressLine2 + ' ' + companyAddressLine3).trim().replace(/\s+/g, ' ');
    const normalizedFull = companyFullAddress.replace(/\s+/g, ' ').trim();
    if (combinedAddress.length < normalizedFull.length * 0.95) {
      // Jika ada yang hilang lebih dari 5%, gunakan alamat lengkap di baris 1
      companyAddressLine1 = companyFullAddress;
      companyAddressLine2 = '';
      companyAddressLine3 = '';
    }
  }

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>Invoice ${inv.invNo || ''}</title>

<style>
  @page { 
    size: 9.5in 11in; 
    margin: -28mm 2px -28mm 2px; 
  }
  
  body {
    font-family: sans-serif;
    font-weight: 900;
    font-size: 12px;
    padding: 5mm 2px 2mm 2px;
  }

  .header {
    width: auto;
    padding-bottom: 10px;
    margin-bottom: 15px;
    margin-top: 0;
    border-bottom: none;
  }

  .header-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    position: relative;
    margin-bottom: 10px;
    border-bottom: none;
  }

  .header-left {
    text-align: left;
    font-size: 12px;
    flex-shrink: 0;
    min-width: 200px;
  }

  .header-left > div {
    margin-bottom: 1px;
  }

  .info-table {
    border-collapse: collapse;
    border: none;
    width: auto;
  }

  .info-table tr {
    vertical-align: top;
  }

  .info-table td {
    border: none;
  }

  .info-td-label {
    font-weight: 900;
    white-space: nowrap;
    padding: 2px 0;
    padding-right: 8px;
    min-width: 90px;
  }

  .info-td-colon {
    padding: 2px 6px;
    white-space: nowrap;
    vertical-align: top;
  }

  .info-td-value {
    padding: 2px 0;
    word-break: break-word;
    max-width: 220px;
  }

  .header-left-center {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
  }

  .info-label {
    display: inline-block;
    font-weight: 900;
    width: 110px;
    vertical-align: top;
    padding-right: 4px;
  }

  .info-label-text {
    text-align: left;
    display: inline-block;
  }

  .info-label-colon {
    display: inline-block;
    margin-left: 4px;
  }

  .info-value {
    display: inline-block;
    word-wrap: break-word;
    word-break: break-word;
    vertical-align: top;
    margin-left: 4px;
  }

  .info-value-line {
    display: block;
    margin: 0;
    padding: 0;
    line-height: 1.6;
  }

  .info-value-line:first-child {
    margin-bottom: 0;
  }

  .info-value-line:not(:first-child) {
    margin-top: 2px;
    margin-bottom: 0;
  }

  .invoice-title {
    font-size: 28px;
    font-weight: 900;
    text-align: center;
    text-decoration: underline;
    margin-top: -25mm;
    margin-left: 30px;
    position: relative;
    z-index: 20;
  }

  .header-logo {
    height: 100px;
    width: auto;
    margin-left: 0cm;
    margin-top: 0;
    position: relative;
    z-index: 10;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .header-logo[src=""],
  .header-logo:not([src]) {
    display: none;
  }

  .header-right {
    text-align: left;
    font-size: 12px;
    flex-shrink: 0;
    margin-left: auto;
    padding-right: 8px;
    max-width: 35%;
    margin-right: 8px;
  }

  .company-name {
    font-weight: 900;
    font-size: 15px;
    margin-bottom: 4px;
  }

  .info-label-text.kepada-label,
  .info-label-text.bank-label {
    font-weight: 900;
  }

  .company-address {
    font-size: 12px;
    line-height: 1.4;
    margin-bottom: 4px;
  }
  .company-address-line {
    display: block;
  }

  .bank-info {
    font-size: 14px;
    line-height: 1.4;
    font-weight: 900; 

  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 12px;
  }

  th, td {
    border: none;
    padding: 6px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f2f2f2;
    border-top: 1px solid #000;

    border-bottom: 3px double #000;
  }

  .item-table tbody tr:last-child td {
    border-bottom: 1px solid #000;
  }

  .text-right {
    text-align: right;
  }

  .summary-wrapper {
    margin-top: 1mm;
    display: flex;
    justify-content: space-between;
  }

  .summary-left {
    width: 30%;
  }

  .summary-center {
    width: 35%;
  }

  .summary-right {
    width: 30%;
  }

  .row {
    display: flex;
    justify-content: space-between;
    padding: 4px 0;
  }

  .strong {
    font-weight: 900;
  }

  .summary-table {
    width: 100%;
    border-collapse: collapse;
  }

  .summary-table td {
    padding: 4px 4px;
    border: none;
  }

  .summary-table td:first-child {
    text-align: right;
    white-space: nowrap;
    min-width: 80px;
    padding-right: 4px;
  }

  .summary-table td:nth-child(2) {
    text-align: left;
    padding-left: 4px;
    padding-right: 4px;
  }

  .summary-table td:nth-child(3) {
    text-align: right;
    padding-left: 4px;
    padding-right: 4px;
  }

  .summary-table td:nth-child(4) {
    text-align: left;
    padding-left: 4px;
  }

  .summary-table td:last-child {
    text-align: right;
  }

  .summary-table tr.strong td {
    font-weight: 900;
  }

  .summary-table tr:last-child td {
    border-bottom: none;
  }

  .summary-right .summary-table td:first-child {
    width: auto;
    padding-right: 2px;
    white-space: nowrap;
  }

  .summary-right .summary-table td:nth-child(2) {
    padding-left: 2px;
    padding-right: 8px;
    text-align: right;
  }

  .signature-block {
    margin-top: 20px;
    text-align: left;
  }

  .signature-name {
    margin-top: 50px;
    font-weight: 900;
  }

  .keterangan-block {
    line-height: 1.8;
    max-height: none;
    overflow: visible;
    word-wrap: break-word;
    word-break: break-word;
  }

  .keterangan-label {
    display: inline-block;
    font-weight: 900;
    width: 90px;
    vertical-align: top;
    padding-right: 4px;
  }

  .keterangan-label-text {
    text-align: left;
    display: inline-block;
  }

  .keterangan-label-colon {
    display: inline-block;
    margin-left: 4px;
  }

  .keterangan-value {
    display: inline-block;
    word-wrap: break-word;
    word-break: break-word;
    vertical-align: top;
    margin-left: -12mm;
  }

  .keterangan-item {
    display: block;
    margin: 0;
    padding: 2px 0;
    word-wrap: break-word;
    word-break: break-word;
    white-space: pre-wrap;
    min-height: 1.2em;
    line-height: 1.6;
  }

</style>
</head>

<body>

  <!-- HEADER -->
  <div class="header">
    <div class="header-top">
      <div class="header-left">
        <table class="info-table">
          <tr>
            <td class="info-td-label">No Transaksi</td>
            <td class="info-td-colon">:</td>
            <td class="info-td-value">${inv.invNo || '-'}</td>
          </tr>
          <tr>
            <td class="info-td-label">Tanggal</td>
            <td class="info-td-colon">:</td>
            <td class="info-td-value">${inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('id-ID') : '-'}</td>
          </tr>
          <tr>
            <td class="info-td-label">Pelanggan</td>
            <td class="info-td-colon">:</td>
            <td class="info-td-value" style="font-weight: 900;">${inv.customer || '-'}</td>
          </tr>
          <tr>
            <td class="info-td-label">Alamat</td>
            <td class="info-td-colon">:</td>
            <td class="info-td-value">
              ${customerAddressLine1 || ''}${customerAddressLine2 ? `<br/>${customerAddressLine2}` : ''}${customerAddressLine3 ? `<br/>${customerAddressLine3}` : ''}
            </td>
          </tr>
          <tr>
            <td class="info-td-label">NPWP</td>
            <td class="info-td-colon">:</td>
            <td class="info-td-value">${customerNpwp || ''}</td>
          </tr>
        </table>
      </div>
      <div class="header-left-center">
        <div class="invoice-title">INVOICE</div>
        <img src="${logoSrc}" class="header-logo" alt="Logo" onerror="this.style.display='none'; this.onerror=null;" />
      </div>
      <div class="header-right">
        <div class="company-name">${company.companyName || ''}</div>
        <div class="company-address">
          ${companyAddressLine1 ? `<span class="company-address-line">${companyAddressLine1}</span>` : ''}
          ${companyAddressLine2 ? `<span class="company-address-line">${companyAddressLine2}</span>` : ''}
          ${companyAddressLine3 ? `<span class="company-address-line">${companyAddressLine3}</span>` : ''}
        </div>
        <div class="bank-info">
          Bank MANDIRI, a/c : 156-00-28092015<br/>KCP Cikarang Central City<br/>a/n : PT. Trimalaksana Jaya P
        </div>
      </div>
    </div>
  </div>

  <!-- TABLE ITEM -->
  <table class="item-table">
    <thead>
      <tr>
        <th>No</th>
        <th>Kode Item</th>
        <th>Nama Item</th>
        ${!hideSO ? '<th>SO</th>' : ''}
        <th>${hideSO ? 'Jml Satuan' : 'Satuan'}</th>
        <th>Harga</th>
        ${hideSO ? '<th>POT</th>' : ''}
        <th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${lines.map((l: any, i: number): string => {
    let name = productMap[l.itemSku] || l.itemSku;
    // Hapus informasi SO dari nama produk jika ada (format: "Product Name (SO: xxx)")
    name = name.replace(/\s*\(SO:\s*[^)]+\)/gi, '').trim();
    const code = productCodeMap[l.itemSku] || ''; // Ambil kode dari productCodeMap, kosongkan jika tidak ada
    const soNo = l.soNo || ''; // Ambil SO number dari line
    const pot = l.pot || 0; // Ambil POT dari line (khusus trucking)
    const totalLine = Number(l.qty || 0) * Number(l.price || 0);

    return `
          <tr>
            <td>${i + 1}</td>
            <td>${code || ''}</td>
            <td>${name}</td>
            ${!hideSO ? `<td>${soNo || '-'}</td>` : ''}
            <td>${l.qty} ${l.unit || 'PCS'}</td>
            <td>${Number(l.price).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            ${hideSO ? `<td>${Number(pot).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>` : ''}
            <td>${totalLine.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
  }).join('')}
      ${Array(Math.max(0, 53 - lines.length)).fill(0).map(() => `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          ${!hideSO ? '<td></td>' : ''}
          <td></td>
          <td></td>
          ${hideSO ? '<td></td>' : ''}
          <td></td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- SUMMARY -->
  <div class="summary-wrapper">
    <div class="summary-left">
      <div class="keterangan-block">
        <table style="border-collapse:collapse; border:none; width:auto;">
          <tr>
            <td style="font-weight:900; white-space:nowrap; vertical-align:top; padding-right:4px;">Keterangan</td>
            <td style= padding: 0 6px;">:</td>
            <td style="vertical-align:top; word-break:break-word;">
            ${inv.notes ?
      (() => {
        const notesDisplay = inv.notes.trim();
        if (notesDisplay.length === 0) return '-';
        const poMatches = notesDisplay.match(/PO\s*:\s*([^\s]+)/gi) || [];
        const doMatches = notesDisplay.match(/DO\s*:\s*([^\s]+)/gi) || [];
        if (poMatches.length > 0 || doMatches.length > 0) {
          return [...poMatches, ...doMatches].join('<br/>');
        }
        return notesDisplay;
      })() :
      (soNoList.length > 0 ? soNoList.join('<br/>') : '-')
    }
            </td>
          </tr>
        </table>
      </div>

      <!-- SIGNATURE -->
      <div class="signature-block">
        Hormat kami<br/><br/><br/>
        <div class="signature-name">
          ${bom.tandaTangan || '(.........................)'}
        </div>
      </div>
    </div>

    <div class="summary-center">
      <table class="summary-table">
        <tr>
          <td>Jml Item :</td>
          <td></td>
          <td>${lines.length}</td>
        </tr>
        <tr>
          <td>Potongan :</td>
          <td>${discountPercent.toFixed(2)}%</td>
          <td>${discount.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Pajak :</td>
          <td></td>
          <td>${tax.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Lain-lain :</td>
          <td></td>
          <td>${(bom.biayaLain || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Tanggal Jatuh Tempo :</td>
          <td></td>
          <td>${formattedTanggalJt || '-'}</td>
        </tr>
      </table>
    </div>

    <div class="summary-right">
      <table class="summary-table">
        <tr>
          <td>Sub Total :</td>
          <td>${subtotal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr class="strong">
          <td>Total Akhir :</td>
          <td>${total.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>DP PO :</td>
          <td>${dpPo.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Tunai :</td>
          <td>${tunai.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Kredit :</td>
          <td>${kredit.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>K.Debet :</td>
          <td>${kredit.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>K.Kredit :</td>
          <td>${kredit.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
        <tr>
          <td>Kembali :</td>
          <td>${(bom.kembaliKeKasir || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        </tr>
      </table>
    </div>
  </div>

</body>
</html>`;
  } catch (error: any) {
    console.error('Error generating invoice HTML:', error);
    return `<div style="color: red; padding: 20px;">Error generating invoice: ${error.message}</div>`;
  }
}

// Template 2: Layout baru sesuai spesifikasi
function generateInvoiceHtmlTemplate2({
  logo,
  company,
  inv,
  customerAddress = '',
  customerNpwp = '',
  soSpecNote = '',
  productMap = {},
  productCodeMap = {}, // Map untuk kode item
  hideSO = false // Parameter untuk hide kolom SO (khusus trucking)
}: any): string {

  // Ensure logo is base64 string, fallback ke hardcoded logo
  const logoSrc = ensureLogoIsBase64(logo);

  const bom = inv.bom || {};
  const lines = inv.lines || [];

  const subtotal = bom.subtotal ||
    lines.reduce((s: number, l: any) => s + Number(l.qty || 0) * Number(l.price || 0), 0);

  const total = bom.total || subtotal;

  const tax = bom.tax || 0;
  const discount = bom.discount || 0;
  const biayaLain = bom.biayaLain || 0;

  // Fungsi terbilang untuk konversi angka ke bahasa Indonesia
  const terbilang = (angka: number): string => {
    const bilangan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

    if (angka < 12) {
      return bilangan[angka];
    } else if (angka < 20) {
      return terbilang(angka - 10) + ' Belas';
    } else if (angka < 100) {
      return terbilang(Math.floor(angka / 10)) + ' Puluh' + (angka % 10 !== 0 ? ' ' + terbilang(angka % 10) : '');
    } else if (angka < 200) {
      return 'seratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    } else if (angka < 1000) {
      return terbilang(Math.floor(angka / 100)) + ' Ratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    } else if (angka < 2000) {
      return 'seribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    } else if (angka < 1000000) {
      return terbilang(Math.floor(angka / 1000)) + ' Ribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    } else if (angka < 1000000000) {
      return terbilang(Math.floor(angka / 1000000)) + ' Juta' + (angka % 1000000 !== 0 ? ' ' + terbilang(angka % 1000000) : '');
    } else if (angka < 1000000000000) {
      return terbilang(Math.floor(angka / 1000000000)) + ' Milyar' + (angka % 1000000000 !== 0 ? ' ' + terbilang(angka % 1000000000) : '');
    } else {
      return terbilang(Math.floor(angka / 1000000000000)) + ' Trilyun' + (angka % 1000000000000 !== 0 ? ' ' + terbilang(angka % 1000000000000) : '');
    }
  };

  // Format terbilang dengan minimal 3-4 kata per baris
  const formatTerbilangWithMinWords = (text: string, minWordsPerLine: number = 6): string => {
    const words = text.split(' ');
    if (words.length <= minWordsPerLine) {
      return text; // Jika kurang dari minWordsPerLine, return as is
    }

    // Gabungkan kata-kata menjadi kelompok dengan minimal minWordsPerLine kata per baris
    const lines: string[] = [];
    for (let i = 0; i < words.length; i += minWordsPerLine) {
      const lineWords = words.slice(i, Math.min(i + minWordsPerLine, words.length));
      // Gunakan non-breaking space untuk kata-kata dalam satu baris
      const line = lineWords.join('\u00A0'); // Non-breaking space
      lines.push(line);
    }

    // Gabungkan dengan <br/> untuk baris baru
    return lines.join('<br/>');
  };

  const terbilangText = terbilang(Math.floor(total)).charAt(0).toUpperCase() + terbilang(Math.floor(total)).slice(1) + ' Rupiah';
  const totalTerbilang = formatTerbilangWithMinWords(terbilangText, 6);

  // Hitung persentase potongan
  const discountPercent = subtotal > 0 ? (discount / subtotal) * 100 : 0;

  // Format tanggal dengan waktu
  const invoiceDateObj = inv.createdAt ? new Date(inv.createdAt) : new Date();
  const invoiceDate = invoiceDateObj.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const invoiceTime = invoiceDateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const invoiceDateTime = `${invoiceDate} ${invoiceTime.replace(/:/g, '.')}`;
  
  // Hitung tanggal jatuh tempo dari createdAt + topDays
  let tanggalJtDate = bom.tanggalJt || '';
  if (!tanggalJtDate && inv.createdAt) {
    const createdDate = new Date(inv.createdAt);
    const topDays = bom.topDays || 30; // Default 30 hari jika tidak ada
    const dueDate = new Date(createdDate);
    dueDate.setDate(dueDate.getDate() + topDays);
    tanggalJtDate = dueDate.toISOString();
  }
  
  // Format tanggal jatuh tempo (dd/mm/yyyy)
  const tanggalJt = tanggalJtDate ? (() => {
    const date = new Date(tanggalJtDate);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  })() : '';

  // Format customer address
  const customerName = inv.customer || '';
  const customerAddressLines = customerAddress ? customerAddress.split('\n').filter((l: string) => l.trim()) : [];

  // Split customer address menjadi 3 baris (sama seperti template 1)
  let customerAddressLine1 = '';
  let customerAddressLine2 = '';
  let customerAddressLine3 = '';

  if (customerAddress) {
    const isLongAddress = customerAddress.length > 30;
    const isVeryLongAddress = customerAddress.length > 50;
    const kabupatenIndex = customerAddress.toLowerCase().indexOf('kabupaten');
    const lastCommaIndex = customerAddress.lastIndexOf(',');
    const words = customerAddress.split(/\s+/);

    if (isVeryLongAddress && words.length > 10) {
      const thirdPoint = Math.ceil(words.length / 3);
      const twoThirdPoint = Math.ceil(words.length * 2 / 3);
      customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
      customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
      customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
    } else if (kabupatenIndex !== -1) {
      customerAddressLine1 = customerAddress.substring(0, kabupatenIndex).trim();
      const afterKabupaten = customerAddress.substring(kabupatenIndex).trim();
      if (afterKabupaten.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterKabupaten.length / 2);
        const spaceIndex = afterKabupaten.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterKabupaten.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterKabupaten.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterKabupaten;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterKabupaten;
        customerAddressLine3 = '';
      }
    } else if (lastCommaIndex !== -1 && (lastCommaIndex > customerAddress.length * 0.3 || isLongAddress)) {
      customerAddressLine1 = customerAddress.substring(0, lastCommaIndex).trim();
      const afterComma = customerAddress.substring(lastCommaIndex + 1).trim();
      if (afterComma.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterComma.length / 2);
        const spaceIndex = afterComma.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterComma.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterComma.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterComma;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterComma;
        customerAddressLine3 = '';
      }
    } else if (isLongAddress) {
      if (words.length > 10 && isVeryLongAddress) {
        const thirdPoint = Math.ceil(words.length / 3);
        const twoThirdPoint = Math.ceil(words.length * 2 / 3);
        customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
        customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
        customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
      } else if (words.length > 6) {
        const midPoint = Math.ceil(words.length / 2);
        customerAddressLine1 = words.slice(0, midPoint).join(' ');
        customerAddressLine2 = words.slice(midPoint).join(' ');
        customerAddressLine3 = '';
      } else {
        const midPoint = Math.ceil(customerAddress.length / 2);
        const spaceIndex = customerAddress.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine1 = customerAddress.substring(0, spaceIndex).trim();
          customerAddressLine2 = customerAddress.substring(spaceIndex).trim();
          customerAddressLine3 = '';
        } else {
          customerAddressLine1 = customerAddress.substring(0, midPoint).trim();
          customerAddressLine2 = customerAddress.substring(midPoint).trim();
          customerAddressLine3 = '';
        }
      }
    } else {
      customerAddressLine1 = customerAddress;
      customerAddressLine2 = '';
      customerAddressLine3 = '';
    }
  }

  // Ambil nomor SO customer (bisa string atau array)
  const soNo = bom.soNo || inv.soNo || '';
  const soNoList = Array.isArray(soNo) ? soNo : (soNo ? [soNo] : []);

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>Invoice ${inv.invNo || ''}</title>

<style>
  @page { 
    size: 9.5in 11in; 
    margin: -30mm 2px -30mm 2px; 
  }
  
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: sans-serif;
    font-weight: 900;
    font-size: 12px;
    padding: 0 2px 2mm 2px;
    color: #000;
  }

  .header-container {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .header-left {
    flex: 1;
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .logo-container {
    flex-shrink: 0;
  }

  .logo-container img {
    max-width: 100px;
    max-height: 100px;
    object-fit: contain;
  }

  .company-info {
    flex: 1;
  }

  .company-name {
    font-weight: 900;
    font-size: 15px;
    margin-bottom: 4px;
    text-transform: uppercase;
  }

  .company-address {
    font-size: 12px;
    line-height: 1.3;
    margin-bottom: 4px;
  }

  .company-bank {
    font-size: 14px;
    line-height: 1.3;
  }

  .header-right {
    text-align: right;
    flex-shrink: 0;
    min-width: 200px;
  }

  .invoice-info-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 4px;
    font-size: 12px;
  }

  .invoice-info-label {
    width: 110px;
    flex-shrink: 0;
    text-align: left;
    white-space: nowrap;
  }

  .invoice-info-colon {
    width: 12px;
    flex-shrink: 0;
    text-align: left;
    padding-right: 0;
  }

  .invoice-info-value {
    flex: 1;
    text-align: left;
  }

  .divider {

    margin: 8px 0;
  }

  .invoice-title-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 8px 0 15px 0;
    gap: 10px;
  }

  .invoice-title-line {
    flex: 1;
    height: 1px;
    background-color: #000;
  }

  .invoice-title-text {
    font-size: 26px;
    font-weight: 900;
    text-decoration: underline;
    text-transform: uppercase;
    padding: 0 10px;
  }

  .customer-section {
    margin-bottom: 15px;
  }

  .customer-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .customer-label {
    font-weight: 900;
    min-width: 60px;
  }

  .customer-label-colon {
    margin: 0 4px;
  }

  .customer-value {
    flex: 1;
    font-size: 12px;
    line-height: 1.5;
    margin: 1px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 12px;
  }

  th, td {
    border: none;
    padding: 6px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f2f2f2;

    border-bottom: 3px double #000;
  }

  tbody tr:last-child td {
    border-bottom: 1px solid #000;
  }

  .text-right {
    text-align: right;
  }

  .footer-container {
    margin-top: 0px;
  }

  .footer-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .footer-left {
    flex: 1;
    padding-right: 20px;
    padding-left: 0 !important;
    padding-top: 0;
    padding-bottom: 0;
    margin-left: 0 !important;
    margin-right: 0;
    margin-top: 0;
    margin-bottom: 0;
  }

  .terbilang-section {
    margin-bottom: 15px;
    display: flex;
    align-items: flex-start;
    gap: 5px;
  }

  .terbilang-label {
    font-weight: 900;
    flex-shrink: 0;
  }

  .terbilang-content {
    font-size: 12px;
    line-height: 1.5;
    font-style: italic;
    flex: 1;
    word-spacing: 2px;
    /* Pastikan minimal 3-4 kata per baris sebelum wrap */
    min-width: 0;
    overflow-wrap: break-word;
    word-wrap: break-word;
  }

  .notes-section {
    margin-bottom: 20px;
    padding: 0;
    margin-left: 0;
    margin-right: 0;
    display: block;
  }

  .notes-label {
    font-weight: 900;
    margin-bottom: 5px;
    padding: 0;
    margin-left: 0;
    margin-top: 0;
    margin-right: 0;
    text-indent: 0;
    display: block;
  }

  .notes-content {
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-wrap: break-word;
    padding: 0 !important;
    margin: 0 !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    text-align: left !important;
    text-indent: 0 !important;
    display: block;
    width: 100%;
    box-sizing: border-box;
    position: relative;
    left: 0 !important;
  }

  .footer-center {
    text-align: center;
    min-width: 200px;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin-right: 2.5cm;
  }

  .signature-label {
    font-weight: 900;
    margin-bottom: 80px;
  }

  .signature-name {
    margin-top: 30px;
    font-weight: 900;
  }

  .footer-right {
    text-align: right;
    min-width: 200px;
    flex: 1;
    display: flex;
    justify-content: flex-end;
  }

  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .summary-table td {
    padding: 4px 8px;
    border: none;
  }

  .summary-table td:first-child {
    text-align: left;
  }

  .summary-table td:last-child {
    text-align: right;
    font-weight: 900;
  }

  .summary-row-total {

    padding-top: 5px;
    margin-top: 5px;
  }

  .summary-row-bold {
    font-weight: 900;
  }

  /* Force notes alignment - override semua */
  .footer-left .notes-section {
    padding: 0 !important;
    margin: 0 0 20px 0 !important;
  }
  
  .footer-left .notes-label {
    padding: 0 !important;
    margin: 0 0 5px 0 !important;
    text-indent: 0 !important;
  }
  
  .footer-left .notes-content {
    padding: 0 !important;
    margin: 0 !important;
    text-indent: 0 !important;
    left: 0 !important;
    position: relative;
  }
</style>
</head>
<body>

  <!-- HEADER -->
  <div class="header-container">
    <div class="header-left">
      <div class="logo-container">
        ${logo ? `<img src="${logoSrc}" alt="Logo" />` : ''}
      </div>
      <div class="company-info">
        <div class="company-name">${company.companyName || 'PT TRIMA LAKSANA JAYA PRATAMA'}</div>
        <div class="company-address">
          ${company.address || 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi'}<br/>
          ${company.npwp ? `NPWP: ${company.npwp}` : ''}
        </div>
        <div class="company-bank">
          Bank MANDIRI, a/c : 156-00-28092015<br/>KCP Cikarang Central City<br/>a/n : PT. Trimalaksana Jaya P
        </div>
      </div>
    </div>
    <div class="header-right">
      <div class="invoice-info-row">
        <span class="invoice-info-label">No Transaksi</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${inv.invNo || '-'}</span>
      </div>
      <div class="invoice-info-row">
        <span class="invoice-info-label">Tanggal</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${invoiceDateTime}</span>
      </div>
    </div>
  </div>

  <div class="invoice-title-wrapper">
    <div class="invoice-title-line"></div>
    <div class="invoice-title-text">INVOICE</div>
    <div class="invoice-title-line"></div>
  </div>

  <!-- CUSTOMER SECTION -->
  <div class="customer-section">
    <div class="customer-row">
      <span class="customer-label">Nama</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value" style="font-weight: 900;">${customerName}</span>
    </div>
    <div class="customer-row">
      <span class="customer-label">Alamat</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value">
        ${customerAddressLine1 ? customerAddressLine1 : ''}
        ${customerAddressLine2 ? `<br/>${customerAddressLine2}` : ''}
        ${customerAddressLine3 ? `<br/>${customerAddressLine3}` : ''}
        ${customerNpwp ? `<br/>NPWP: ${customerNpwp}` : ''}
    </div>
  </div>

  <!-- TABLE ITEM -->
  <table>
    <thead>
      <tr>
        <th>No</th>
        <th>Kode Item</th>
        <th>Nama Item</th>
        ${!hideSO ? '<th>SO</th>' : ''}
        <th>${hideSO ? 'Jml Satuan' : 'Satuan'}</th>
        <th>Harga</th>
        ${hideSO ? '<th>POT</th>' : ''}
        <th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${lines.map((l: any, i: number): string => {
        let name = productMap[l.itemSku] || l.itemSku;
        // Hapus informasi SO dari nama produk jika ada (format: "Product Name (SO: xxx)")
        name = name.replace(/\s*\(SO:\s*[^)]+\)/gi, '').trim();

        // Gunakan productCodeMap jika sudah di-set dengan benar (sudah menggunakan productCodeDisplay)
        let code = productCodeMap[l.itemSku] || '';
        if (!code) {
          // Fallback: gunakan itemSku sebagai code
          code = l.itemSku || '';
        }

        const soNo = l.soNo || ''; // Ambil SO number dari line
        const pot = l.pot || 0; // Ambil POT dari line (khusus trucking)
        const totalLine = Number(l.qty || 0) * Number(l.price || 0);

        return `
          <tr>
            <td>${i + 1}</td>
            <td>${code || ''}</td>
            <td>${name}</td>
            ${!hideSO ? `<td>${soNo || '-'}</td>` : ''}
            <td>${l.qty} ${l.unit || 'PCS'}</td>
            <td>${Number(l.price).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            ${hideSO ? `<td>${Number(pot).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>` : ''}
            <td>${totalLine.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
      }).join('')}
      ${Array(Math.max(0, 53 - lines.length)).fill(0).map(() => `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          ${!hideSO ? '<td></td>' : ''}
          <td></td>
          <td></td>
          ${hideSO ? '<td></td>' : ''}
          <td></td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- FOOTER -->
  <div class="footer-container">
    <div class="footer-top">
      <div class="footer-left">
        <div class="terbilang-section">
          <div class="terbilang-label">Terbilang:</div>
          <div class="terbilang-content">${totalTerbilang}</div>
        </div>
        <div class="notes-section">
          <div class="notes-label">Pesan:</div>
          <div class="notes-content">${inv.notes ?
      (() => {
        const notesDisplay = inv.notes.trim();
        if (notesDisplay.length === 0) {
          return '-';
        }
        
        // Split by "PO :" dan "DO :" untuk extract individual items
        const poMatches = notesDisplay.match(/PO\s*:\s*([^\s]+)/gi) || [];
        const doMatches = notesDisplay.match(/DO\s*:\s*([^\s]+)/gi) || [];
        
        if (poMatches.length > 0 || doMatches.length > 0) {
          // Render vertical list
          let html = '';
          poMatches.forEach((po: string) => {
            html += `<div style="margin: 2px 0;">${po}</div>`;
          });
          doMatches.forEach((do_: string) => {
            html += `<div style="margin: 2px 0;">${do_}</div>`;
          });
          return html;
        }
        
        return notesDisplay;
      })() :
      (soSpecNote || '-')
    }</div>
        </div>
      </div>

      <div class="footer-center">
        <div class="signature-label">Hormat Kami</div>
        <div class="signature-name">
          ${bom.tandaTangan || 'M Ali Audah'}
        </div>
      </div>

      <div class="footer-right">
        <table class="summary-table">
          <tr>
            <td>Subtotal:</td>
            <td>${subtotal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${(bom.dpPo || 0) > 0 ? `
          <tr>
            <td>DP:</td>
            <td>${(bom.dpPo || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          ${tax > 0 ? `
          <tr>
            <td>PPN(${bom.taxPercent || 11}%):</td>
            <td>${tax.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          <tr class="summary-row-total summary-row-bold">
            <td>Total:</td>
            <td>${total.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr class="summary-row-total">
            <td>Sisa Akhir:</td>
            <td>${(total - (bom.dpPo || 0) - (bom.tunai || 0) - (bom.kredit || 0)).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        </table>
      </div>
    </div>
  </div>

</body>
</html>`;
}

function generateInvoiceHtmlTemplate3({
  logo,
  company,
  inv,
  customerAddress = '',
  customerNpwp = '',
  soSpecNote = '',
  productMap = {},
  productCodeMap = {}, // Map untuk kode item
  hideSO = false // Parameter untuk hide kolom SO (khusus trucking)
}: any): string {

  // Ensure logo is base64 string, fallback ke hardcoded logo
  const logoSrc = ensureLogoIsBase64(logo);

  const bom = inv.bom || {};
  const lines = inv.lines || [];

  const subtotal = bom.subtotal ||
    lines.reduce((s: number, l: any) => s + Number(l.qty || 0) * Number(l.price || 0), 0);

  const total = bom.total || subtotal;

  const tax = bom.tax || 0;
  const discount = bom.discount || 0;
  const biayaLain = bom.biayaLain || 0;

  // Hitung persentase potongan
  const discountPercent = subtotal > 0 ? (discount / subtotal) * 100 : 0;

  // Format tanggal dengan waktu
  const invoiceDateObj = inv.createdAt ? new Date(inv.createdAt) : new Date();
  const invoiceDate = invoiceDateObj.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const invoiceTime = invoiceDateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const invoiceDateTime = `${invoiceDate} ${invoiceTime.replace(/:/g, '.')}`;
  
  // Hitung tanggal jatuh tempo dari createdAt + topDays
  let tanggalJtDate = bom.tanggalJt || '';
  if (!tanggalJtDate && inv.createdAt) {
    const createdDate = new Date(inv.createdAt);
    const topDays = bom.topDays || 30; // Default 30 hari jika tidak ada
    const dueDate = new Date(createdDate);
    dueDate.setDate(dueDate.getDate() + topDays);
    tanggalJtDate = dueDate.toISOString();
  }
  
  // Format tanggal jatuh tempo (dd/mm/yyyy)
  const tanggalJt = tanggalJtDate ? (() => {
    const date = new Date(tanggalJtDate);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  })() : '';

  // Format customer address
  const customerName = inv.customer || '';
  const customerAddressLines = customerAddress ? customerAddress.split('\n').filter((l: string) => l.trim()) : [];

  // Split customer address menjadi 3 baris (sama seperti template 2)
  let customerAddressLine1 = '';
  let customerAddressLine2 = '';
  let customerAddressLine3 = '';

  if (customerAddress) {
    const isLongAddress = customerAddress.length > 30;
    const isVeryLongAddress = customerAddress.length > 50;
    const kabupatenIndex = customerAddress.toLowerCase().indexOf('kabupaten');
    const lastCommaIndex = customerAddress.lastIndexOf(',');
    const words = customerAddress.split(/\s+/);

    if (isVeryLongAddress && words.length > 10) {
      const thirdPoint = Math.ceil(words.length / 3);
      const twoThirdPoint = Math.ceil(words.length * 2 / 3);
      customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
      customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
      customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
    } else if (kabupatenIndex !== -1) {
      customerAddressLine1 = customerAddress.substring(0, kabupatenIndex).trim();
      const afterKabupaten = customerAddress.substring(kabupatenIndex).trim();
      if (afterKabupaten.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterKabupaten.length / 2);
        const spaceIndex = afterKabupaten.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterKabupaten.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterKabupaten.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterKabupaten;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterKabupaten;
        customerAddressLine3 = '';
      }
    } else if (lastCommaIndex !== -1 && (lastCommaIndex > customerAddress.length * 0.3 || isLongAddress)) {
      customerAddressLine1 = customerAddress.substring(0, lastCommaIndex).trim();
      const afterComma = customerAddress.substring(lastCommaIndex + 1).trim();
      if (afterComma.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterComma.length / 2);
        const spaceIndex = afterComma.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterComma.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterComma.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterComma;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterComma;
        customerAddressLine3 = '';
      }
    } else if (isLongAddress) {
      if (words.length > 10 && isVeryLongAddress) {
        const thirdPoint = Math.ceil(words.length / 3);
        const twoThirdPoint = Math.ceil(words.length * 2 / 3);
        customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
        customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
        customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
      } else if (words.length > 6) {
        const midPoint = Math.ceil(words.length / 2);
        customerAddressLine1 = words.slice(0, midPoint).join(' ');
        customerAddressLine2 = words.slice(midPoint).join(' ');
        customerAddressLine3 = '';
      } else {
        const midPoint = Math.ceil(customerAddress.length / 2);
        const spaceIndex = customerAddress.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine1 = customerAddress.substring(0, spaceIndex).trim();
          customerAddressLine2 = customerAddress.substring(spaceIndex).trim();
          customerAddressLine3 = '';
        } else {
          customerAddressLine1 = customerAddress.substring(0, midPoint).trim();
          customerAddressLine2 = customerAddress.substring(midPoint).trim();
          customerAddressLine3 = '';
        }
      }
    } else {
      customerAddressLine1 = customerAddress;
      customerAddressLine2 = '';
      customerAddressLine3 = '';
    }
  }

  // Ambil nomor SO customer (bisa string atau array)
  const soNo = bom.soNo || inv.soNo || '';
  const soNoList = Array.isArray(soNo) ? soNo : (soNo ? [soNo] : []);

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>Invoice ${inv.invNo || ''}</title>

<style>
  @page { 
    size: 9.5in 11in; 
    margin: -30mm 2px -30mm 2px; 
  }
  
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: sans-serif;
    font-weight: 900;
    font-size: 12px;
    padding: 0 2px 2mm 2px;
    color: #000;
  }

  .header-container {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .header-left {
    flex: 1;
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .logo-container {
    flex-shrink: 0;
  }

  .logo-container img {
    max-width: 100px;
    max-height: 100px;
    object-fit: contain;
  }

  .company-info {
    flex: 1;
  }

  .company-name {
    font-weight: 900;
    font-size: 15px;
    margin-bottom: 4px;
    text-transform: uppercase;
  }

  .company-address {
    font-size: 12px;
    line-height: 1.3;
    margin-bottom: 4px;
  }

  .company-bank {
    font-size: 14px;
    line-height: 1.3;
  }

  .header-right {
    text-align: right;
    flex-shrink: 0;
    min-width: 200px;
  }

  .invoice-info-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 4px;
    font-size: 12px;
  }

  .invoice-info-label {
    width: 110px;
    flex-shrink: 0;
    text-align: left;
    white-space: nowrap;
  }

  .invoice-info-colon {
    width: 12px;
    flex-shrink: 0;
    text-align: left;
    padding-right: 0;
  }

  .invoice-info-value {
    flex: 1;
    text-align: left;
  }

  .divider {

    margin: 8px 0;
  }

  .invoice-title-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 8px 0 15px 0;
    gap: 10px;
  }

  .invoice-title-line {
    flex: 1;
    height: 1px;
    background-color: #000;
  }

  .invoice-title-text {
    font-size: 26px;
    font-weight: 900;
    text-decoration: underline;
    text-transform: uppercase;
    padding: 0 10px;
  }

  .customer-section {
    margin-bottom: 15px;
  }

  .customer-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .customer-label {
    font-weight: 900;
    min-width: 60px;
  }

  .customer-label-colon {
    margin: 0 4px;
  }

  .customer-value {
    flex: 1;
    font-size: 12px;
    line-height: 1.5;
    margin: 1px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 12px;
  }

  th, td {
    border: none;
    padding: 6px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f2f2f2;

    border-bottom: 3px double #000;
  }

  tbody tr:last-child td {
    border-bottom: 1px solid #000;
  }

  .text-right {
    text-align: right;
  }

  .footer-container {
    margin-top: 0px;
  }

  .footer-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .footer-left {
    flex: 1;
    padding-right: 20px;
    padding-left: 0 !important;
    padding-top: 0;
    padding-bottom: 0;
    margin-left: 0 !important;
    margin-right: 0;
    margin-top: 0;
    margin-bottom: 0;
  }

  .notes-section {
    margin-bottom: 20px;
    padding: 0;
    margin-left: 0;
    margin-right: 0;
    display: block;
  }

  .notes-label {
    font-weight: 900;
    margin-bottom: 5px;
    padding: 0;
    margin-left: 0;
    margin-top: 0;
    margin-right: 0;
    text-indent: 0;
    display: block;
  }

  .notes-content {
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-wrap: break-word;
    padding: 0 !important;
    margin: 0 !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    text-align: left !important;
    text-indent: 0 !important;
    display: block;
    width: 100%;
    box-sizing: border-box;
    position: relative;
    left: 0 !important;
  }

  .footer-center {
    text-align: center;
    min-width: 200px;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin-right: 2.5cm;
  }

  .signature-label {
    font-weight: 900;
    margin-bottom: 80px;
  }

  .signature-name {
    margin-top: 30px;
    font-weight: 900;
  }

  .footer-right {
    text-align: right;
    min-width: 200px;
    flex: 1;
    display: flex;
    justify-content: flex-end;
  }

  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .summary-table td {
    padding: 4px 8px;
    border: none;
  }

  .summary-table td:first-child {
    text-align: left;
  }

  .summary-table td:last-child {
    text-align: right;
    font-weight: 900;
  }

  .summary-row-total {

    padding-top: 5px;
    margin-top: 5px;
  }

  .summary-row-bold {
    font-weight: 900;
  }

  /* Force notes alignment - override semua */
  .footer-left .notes-section {
    padding: 0 !important;
    margin: 0 0 20px 0 !important;
  }
  
  .footer-left .notes-label {
    padding: 0 !important;
    margin: 0 0 5px 0 !important;
    text-indent: 0 !important;
  }
  
  .footer-left .notes-content {
    padding: 0 !important;
    margin: 0 !important;
    text-indent: 0 !important;
    left: 0 !important;
    position: relative;
  }
</style>
</head>
<body>

  <!-- HEADER -->
  <div class="header-container">
    <div class="header-left">
      <div class="logo-container">
        ${logo ? `<img src="${logoSrc}" alt="Logo" />` : ''}
      </div>
      <div class="company-info">
        <div class="company-name">${company.companyName || 'PT TRIMA LAKSANA JAYA PRATAMA'}</div>
        <div class="company-address">
          ${company.address || 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi'}<br/>
          ${company.npwp ? `NPWP: ${company.npwp}` : ''}
        </div>
        <div class="company-bank">
          Bank MANDIRI, a/c : 156-00-28092015<br/>KCP Cikarang Central City<br/>a/n : PT. Trimalaksana Jaya P
        </div>
      </div>
    </div>
    <div class="header-right">
      <div class="invoice-info-row">
        <span class="invoice-info-label">No Transaksi</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${inv.invNo || '-'}</span>
      </div>
      <div class="invoice-info-row">
        <span class="invoice-info-label">Tanggal</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${invoiceDateTime}</span>
      </div>
    </div>
  </div>

  <div class="invoice-title-wrapper">
    <div class="invoice-title-line"></div>
    <div class="invoice-title-text">INVOICE</div>
    <div class="invoice-title-line"></div>
  </div>

  <!-- CUSTOMER SECTION -->
  <div class="customer-section">
    <div class="customer-row">
      <span class="customer-label">Nama</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value" style="font-weight: 900;">${customerName}</span>
    </div>
    <div class="customer-row">
      <span class="customer-label">Alamat</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value">
        ${customerAddressLine1 ? customerAddressLine1 : ''}
        ${customerAddressLine2 ? `<br/>${customerAddressLine2}` : ''}
        ${customerAddressLine3 ? `<br/>${customerAddressLine3}` : ''}
        ${customerNpwp ? `<br/>NPWP: ${customerNpwp}` : ''}
      </span>
    </div>
  </div>

  <!-- TABLE ITEM -->
  <table>
    <thead>
      <tr>
        <th>No</th>
        <th>Kode Item</th>
        <th>Nama Item</th>
        ${!hideSO ? '<th>SO</th>' : ''}
        <th>${hideSO ? 'Jml Satuan' : 'Satuan'}</th>
        <th>Harga</th>
        ${hideSO ? '<th>POT</th>' : ''}
        <th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${lines.map((l: any, i: number): string => {
        let name = productMap[l.itemSku] || l.itemSku;
        // Hapus informasi SO dari nama produk jika ada (format: "Product Name (SO: xxx)")
        name = name.replace(/\s*\(SO:\s*[^)]+\)/gi, '').trim();

        // Gunakan productCodeMap jika sudah di-set dengan benar (sudah menggunakan productCodeDisplay)
        let code = productCodeMap[l.itemSku] || '';
        if (!code) {
          // Fallback: gunakan itemSku sebagai code
          code = l.itemSku || '';
        }

        const soNo = l.soNo || ''; // Ambil SO number dari line
        const pot = l.pot || 0; // Ambil POT dari line (khusus trucking)
        const totalLine = Number(l.qty || 0) * Number(l.price || 0);

        return `
          <tr>
            <td>${i + 1}</td>
            <td>${code || ''}</td>
            <td>${name}</td>
            ${!hideSO ? `<td>${soNo || '-'}</td>` : ''}
            <td>${l.qty} ${l.unit || 'PCS'}</td>
            <td>${Number(l.price).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            ${hideSO ? `<td>${Number(pot).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>` : ''}
            <td>${totalLine.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
      }).join('')}
      ${Array(Math.max(0, 53 - lines.length)).fill(0).map(() => `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          ${!hideSO ? '<td></td>' : ''}
          <td></td>
          <td></td>
          ${hideSO ? '<td></td>' : ''}
          <td></td>
        </tr>
      `).join('')}
    </tbody>
  </table>

  <!-- FOOTER -->
  <div class="footer-container">
    <div class="footer-top">
      <div class="footer-left">
        <div class="notes-section">
          <div class="notes-label">Pesan:</div>
          <div class="notes-content">${inv.notes ?
      (() => {
        const notesDisplay = inv.notes.trim();
        if (notesDisplay.length === 0) {
          return '-';
        }
        
        // Split by "PO :" dan "DO :" untuk extract individual items
        const poMatches = notesDisplay.match(/PO\s*:\s*([^\s]+)/gi) || [];
        const doMatches = notesDisplay.match(/DO\s*:\s*([^\s]+)/gi) || [];
        
        if (poMatches.length > 0 || doMatches.length > 0) {
          // Render vertical list
          let html = '';
          poMatches.forEach((po: string) => {
            html += `<div style="margin: 2px 0;">${po}</div>`;
          });
          doMatches.forEach((do_: string) => {
            html += `<div style="margin: 2px 0;">${do_}</div>`;
          });
          return html;
        }
        
        return notesDisplay;
      })() :
      (soSpecNote || '-')
    }</div>
        </div>
      </div>

      <div class="footer-center">
        <div class="signature-label">Hormat Kami</div>
        <div class="signature-name">
          ${bom.tandaTangan || 'M Ali Audah'}
        </div>
      </div>

      <div class="footer-right">
        <table class="summary-table">
          <tr>
            <td>Subtotal:</td>
            <td>${subtotal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${(bom.dpPo || 0) > 0 ? `
          <tr>
            <td>DP:</td>
            <td>${(bom.dpPo || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          ${tax > 0 ? `
          <tr>
            <td>PPN(${bom.taxPercent || 11}%):</td>
            <td>${tax.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          <tr class="summary-row-total summary-row-bold">
            <td>Total:</td>
            <td>${total.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr class="summary-row-total">
            <td>Sisa Akhir:</td>
            <td>${(total - (bom.dpPo || 0) - (bom.tunai || 0) - (bom.kredit || 0)).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        </table>
      </div>
    </div>
  </div>

</body>
</html>`;
}

// Template 4: Mirip template 2 tapi terbilang di dalam table paling bawah
function generateInvoiceHtmlTemplate4({
  logo,
  company,
  inv,
  customerAddress = '',
  customerNpwp = '',
  soSpecNote = '',
  productMap = {},
  productCodeMap = {},
  hideSO = false
}: any): string {

  // Ensure logo is base64 string, fallback ke hardcoded logo
  const logoSrc = ensureLogoIsBase64(logo);

  const bom = inv.bom || {};
  const lines = inv.lines || [];

  const subtotal = bom.subtotal ||
    lines.reduce((s: number, l: any) => s + Number(l.qty || 0) * Number(l.price || 0), 0);

  const total = bom.total || subtotal;

  const tax = bom.tax || 0;
  const discount = bom.discount || 0;

  // Fungsi terbilang untuk konversi angka ke bahasa Indonesia
  const terbilang = (angka: number): string => {
    const bilangan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

    if (angka < 12) {
      return bilangan[angka];
    } else if (angka < 20) {
      return terbilang(angka - 10) + ' Belas';
    } else if (angka < 100) {
      return terbilang(Math.floor(angka / 10)) + ' Puluh' + (angka % 10 !== 0 ? ' ' + terbilang(angka % 10) : '');
    } else if (angka < 200) {
      return 'seratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    } else if (angka < 1000) {
      return terbilang(Math.floor(angka / 100)) + ' Ratus' + (angka % 100 !== 0 ? ' ' + terbilang(angka % 100) : '');
    } else if (angka < 2000) {
      return 'seribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    } else if (angka < 1000000) {
      return terbilang(Math.floor(angka / 1000)) + ' Ribu' + (angka % 1000 !== 0 ? ' ' + terbilang(angka % 1000) : '');
    } else if (angka < 1000000000) {
      return terbilang(Math.floor(angka / 1000000)) + ' Juta' + (angka % 1000000 !== 0 ? ' ' + terbilang(angka % 1000000) : '');
    } else if (angka < 1000000000000) {
      return terbilang(Math.floor(angka / 1000000000)) + ' Milyar' + (angka % 1000000000 !== 0 ? ' ' + terbilang(angka % 1000000000) : '');
    } else {
      return terbilang(Math.floor(angka / 1000000000000)) + ' Trilyun' + (angka % 1000000000000 !== 0 ? ' ' + terbilang(angka % 1000000000000) : '');
    }
  };

  // Format terbilang dengan minimal 3-4 kata per baris
  const formatTerbilangWithMinWords = (text: string, minWordsPerLine: number = 4): string => {
    const words = text.split(' ');
    if (words.length <= minWordsPerLine) {
      return text;
    }

    const lines: string[] = [];
    for (let i = 0; i < words.length; i += minWordsPerLine) {
      const lineWords = words.slice(i, Math.min(i + minWordsPerLine, words.length));
      const line = lineWords.join('\u00A0');
      lines.push(line);
    }

    return lines.join('<br/>');
  };

  const terbilangText = terbilang(Math.floor(total)).charAt(0).toUpperCase() + terbilang(Math.floor(total)).slice(1) + ' Rupiah';
  const totalTerbilang = formatTerbilangWithMinWords(terbilangText, 4);

  // Format tanggal dengan waktu
  const invoiceDateObj = inv.createdAt ? new Date(inv.createdAt) : new Date();
  const invoiceDate = invoiceDateObj.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const invoiceTime = invoiceDateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const invoiceDateTime = `${invoiceDate} ${invoiceTime.replace(/:/g, '.')}`;

  // Format customer address
  const customerName = inv.customer || '';

  // Split customer address menjadi 3 baris
  let customerAddressLine1 = '';
  let customerAddressLine2 = '';
  let customerAddressLine3 = '';

  if (customerAddress) {
    const isLongAddress = customerAddress.length > 30;
    const isVeryLongAddress = customerAddress.length > 50;
    const kabupatenIndex = customerAddress.toLowerCase().indexOf('kabupaten');
    const lastCommaIndex = customerAddress.lastIndexOf(',');
    const words = customerAddress.split(/\s+/);

    if (isVeryLongAddress && words.length > 10) {
      const thirdPoint = Math.ceil(words.length / 3);
      const twoThirdPoint = Math.ceil(words.length * 2 / 3);
      customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
      customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
      customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
    } else if (kabupatenIndex !== -1) {
      customerAddressLine1 = customerAddress.substring(0, kabupatenIndex).trim();
      const afterKabupaten = customerAddress.substring(kabupatenIndex).trim();
      if (afterKabupaten.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterKabupaten.length / 2);
        const spaceIndex = afterKabupaten.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterKabupaten.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterKabupaten.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterKabupaten;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterKabupaten;
        customerAddressLine3 = '';
      }
    } else if (lastCommaIndex !== -1 && (lastCommaIndex > customerAddress.length * 0.3 || isLongAddress)) {
      customerAddressLine1 = customerAddress.substring(0, lastCommaIndex).trim();
      const afterComma = customerAddress.substring(lastCommaIndex + 1).trim();
      if (afterComma.length > 40 && isVeryLongAddress) {
        const midPoint = Math.ceil(afterComma.length / 2);
        const spaceIndex = afterComma.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine2 = afterComma.substring(0, spaceIndex).trim();
          customerAddressLine3 = afterComma.substring(spaceIndex).trim();
        } else {
          customerAddressLine2 = afterComma;
          customerAddressLine3 = '';
        }
      } else {
        customerAddressLine2 = afterComma;
        customerAddressLine3 = '';
      }
    } else if (isLongAddress) {
      if (words.length > 10 && isVeryLongAddress) {
        const thirdPoint = Math.ceil(words.length / 3);
        const twoThirdPoint = Math.ceil(words.length * 2 / 3);
        customerAddressLine1 = words.slice(0, thirdPoint).join(' ');
        customerAddressLine2 = words.slice(thirdPoint, twoThirdPoint).join(' ');
        customerAddressLine3 = words.slice(twoThirdPoint).join(' ');
      } else if (words.length > 6) {
        const midPoint = Math.ceil(words.length / 2);
        customerAddressLine1 = words.slice(0, midPoint).join(' ');
        customerAddressLine2 = words.slice(midPoint).join(' ');
        customerAddressLine3 = '';
      } else {
        const midPoint = Math.ceil(customerAddress.length / 2);
        const spaceIndex = customerAddress.indexOf(' ', midPoint);
        if (spaceIndex !== -1) {
          customerAddressLine1 = customerAddress.substring(0, spaceIndex).trim();
          customerAddressLine2 = customerAddress.substring(spaceIndex).trim();
          customerAddressLine3 = '';
        } else {
          customerAddressLine1 = customerAddress.substring(0, midPoint).trim();
          customerAddressLine2 = customerAddress.substring(midPoint).trim();
          customerAddressLine3 = '';
        }
      }
    } else {
      customerAddressLine1 = customerAddress;
      customerAddressLine2 = '';
      customerAddressLine3 = '';
    }
  }

  return `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<title>Invoice ${inv.invNo || ''}</title>

<style>
  @page { 
    size: 9.5in 11in; 
    margin: -30mm 2px -30mm 2px; 
  }
  
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: sans-serif;
    font-weight: 900;
    font-size: 12px;
    padding: 0 2px 2mm 2px;
    color: #000;
  }

  .header-container {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .header-left {
    flex: 1;
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .logo-container {
    flex-shrink: 0;
  }

  .logo-container img {
    max-width: 100px;
    max-height: 100px;
    object-fit: contain;
  }

  .company-info {
    flex: 1;
  }

  .company-name {
    font-weight: 900;
    font-size: 15px;
    margin-bottom: 4px;
    text-transform: uppercase;
  }

  .company-address {
    font-size: 12px;
    line-height: 1.3;
    margin-bottom: 4px;
  }

  .company-bank {
    font-size: 14px;
    line-height: 1.3;
  }

  .header-right {
    text-align: right;
    flex-shrink: 0;
    min-width: 200px;
  }

  .invoice-info-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 4px;
    font-size: 12px;
  }

  .invoice-info-label {
    width: 110px;
    flex-shrink: 0;
    text-align: left;
    white-space: nowrap;
  }

  .invoice-info-colon {
    width: 12px;
    flex-shrink: 0;
    text-align: left;
    padding-right: 0;
  }

  .invoice-info-value {
    flex: 1;
    text-align: left;
  }

  .invoice-title-wrapper {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 8px 0 15px 0;
    gap: 10px;
  }

  .invoice-title-line {
    flex: 1;
    height: 1px;
    background-color: #000;
  }

  .invoice-title-text {
    font-size: 26px;
    font-weight: 900;
    text-decoration: underline;
    text-transform: uppercase;
    padding: 0 10px;
  }

  .customer-section {
    margin-bottom: 15px;
  }

  .customer-row {
    display: flex;
    align-items: flex-start;
    margin-bottom: 5px;
  }

  .customer-label {
    font-weight: 900;
    min-width: 60px;
  }

  .customer-label-colon {
    margin: 0 4px;
  }

  .customer-value {
    flex: 1;
    font-size: 12px;
    line-height: 1.5;
    margin: 1px;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 12px;
  }

  th, td {
    border: none;
    padding: 6px;
    text-align: left;
    vertical-align: top;
  }

  th {
    background: #f2f2f2;

    border-bottom: 3px double #000;
  }

  tbody tr:last-child td {
    border-bottom: 1px solid #000;
  }

  .footer-container {
    margin-top: 0px;
  }

  .footer-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .footer-left {
    flex: 1;
    padding-right: 20px;
    padding-left: 0 !important;
    padding-top: 0;
    padding-bottom: 0;
    margin-left: 0 !important;
    margin-right: 0;
    margin-top: 0;
    margin-bottom: 0;
  }

  .notes-section {
    margin-bottom: 20px;
    padding: 0;
    margin-left: 0;
    margin-right: 0;
    display: block;
  }

  .notes-label {
    font-weight: 900;
    margin-bottom: 5px;
    padding: 0;
    margin-left: 0;
    margin-top: 0;
    margin-right: 0;
    text-indent: 0;
    display: block;
  }

  .notes-content {
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-wrap: break-word;
    padding: 0 !important;
    margin: 0 !important;
    margin-left: 0 !important;
    margin-right: 0 !important;
    margin-top: 0 !important;
    margin-bottom: 0 !important;
    text-align: left !important;
    text-indent: 0 !important;
    display: block;
    width: 100%;
    box-sizing: border-box;
    position: relative;
    left: 0 !important;
  }

  .footer-center {
    text-align: center;
    min-width: 200px;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    margin-right: 2.5cm;
  }

  .signature-label {
    font-weight: 900;
    margin-bottom: 80px;
  }

  .signature-name {
    margin-top: 30px;
    font-weight: 900;
  }

  .footer-right {
    text-align: right;
    min-width: 200px;
    flex: 1;
    display: flex;
    justify-content: flex-end;
  }

  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }

  .summary-table td {
    padding: 4px 8px;
    border: none;
  }

  .summary-table td:first-child {
    text-align: left;
  }

  .summary-table td:last-child {
    text-align: right;
    font-weight: 900;
  }

  .summary-row-total {

    padding-top: 5px;
    margin-top: 5px;
  }

  .summary-row-bold {
    font-weight: 900;
  }

  .footer-left .notes-section {
    padding: 0 !important;
    margin: 0 0 20px 0 !important;
  }
  
  .footer-left .notes-label {
    padding: 0 !important;
    margin: 0 0 5px 0 !important;
    text-indent: 0 !important;
  }
  
  .footer-left .notes-content {
    padding: 0 !important;
    margin: 0 !important;
    text-indent: 0 !important;
    left: 0 !important;
    position: relative;
  }

  .terbilang-section {
    margin-bottom: 15px;
    display: flex;
    align-items: flex-start;
    gap: 5px;
  }

  .terbilang-label {
    font-weight: 900;
    flex-shrink: 0;
  }

  .terbilang-content {
    font-size: 12px;
    line-height: 1.5;
    font-style: italic;
    flex: 1;
    word-spacing: 2px;
    min-width: 0;
    overflow-wrap: break-word;
    word-wrap: break-word;
  }
</style>
</head>
<body>

  <!-- HEADER -->
  <div class="header-container">
    <div class="header-left">
      <div class="logo-container">
        ${logo ? `<img src="${logoSrc}" alt="Logo" />` : ''}
      </div>
      <div class="company-info">
        <div class="company-name">${company.companyName || 'PT TRIMA LAKSANA JAYA PRATAMA'}</div>
        <div class="company-address">
          ${company.address || 'Jl. Raya Cikarang Cibarusah Kp. Kukun RT 11/06 Desa Ciantra Kecamatan Cikarang Selatan Kabupaten Bekasi'}<br/>
          ${company.npwp ? `NPWP: ${company.npwp}` : ''}
        </div>
        <div class="company-bank">
          Bank MANDIRI, a/c : 156-00-28092015<br/>KCP Cikarang Central City<br/>a/n : PT. Trimalaksana Jaya P
        </div>
      </div>
    </div>
    <div class="header-right">
      <div class="invoice-info-row">
        <span class="invoice-info-label">No Transaksi</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${inv.invNo || '-'}</span>
      </div>
      <div class="invoice-info-row">
        <span class="invoice-info-label">Tanggal</span>
        <span class="invoice-info-colon">:</span>
        <span class="invoice-info-value">${invoiceDateTime}</span>
      </div>
    </div>
  </div>

  <div class="invoice-title-wrapper">
    <div class="invoice-title-line"></div>
    <div class="invoice-title-text">INVOICE</div>
    <div class="invoice-title-line"></div>
  </div>

  <!-- CUSTOMER SECTION -->
  <div class="customer-section">
    <div class="customer-row">
      <span class="customer-label">Nama</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value" style="font-weight: 900;">${customerName}</span>
    </div>
    <div class="customer-row">
      <span class="customer-label">Alamat</span>
      <span class="customer-label-colon">:</span>
      <span class="customer-value">
        ${customerAddressLine1 ? customerAddressLine1 : ''}
        ${customerAddressLine2 ? `<br/>${customerAddressLine2}` : ''}
        ${customerAddressLine3 ? `<br/>${customerAddressLine3}` : ''}
        ${customerNpwp ? `<br/>NPWP: ${customerNpwp}` : ''}
      </span>
    </div>
  </div>

  <!-- TABLE ITEM -->
  <table>
    <thead>
      <tr>
        <th>No</th>
        <th>Kode Item</th>
        <th>Nama Item</th>
        ${!hideSO ? '<th>SO</th>' : ''}
        <th>${hideSO ? 'Jml Satuan' : 'Satuan'}</th>
        <th>Harga</th>
        ${hideSO ? '<th>POT</th>' : ''}
        <th>Total</th>
      </tr>
    </thead>
    <tbody>
      ${lines.map((l: any, i: number): string => {
        let name = productMap[l.itemSku] || l.itemSku;
        name = name.replace(/\s*\(SO:\s*[^)]+\)/gi, '').trim();

        let code = productCodeMap[l.itemSku] || '';
        if (!code) {
          code = l.itemSku || '';
        }

        const soNo = l.soNo || '';
        const pot = l.pot || 0;
        const totalLine = Number(l.qty || 0) * Number(l.price || 0);

        return `
          <tr>
            <td>${i + 1}</td>
            <td>${code || ''}</td>
            <td>${name}</td>
            ${!hideSO ? `<td>${soNo || '-'}</td>` : ''}
            <td>${l.qty} ${l.unit || 'PCS'}</td>
            <td>${Number(l.price).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            ${hideSO ? `<td>${Number(pot).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>` : ''}
            <td>${totalLine.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        `;
      }).join('')}
      ${Array(Math.max(0, 53 - lines.length)).fill(0).map(() => `
        <tr>
          <td></td>
          <td></td>
          <td></td>
          ${!hideSO ? '<td></td>' : ''}
          <td></td>
          <td></td>
          ${hideSO ? '<td></td>' : ''}
          <td></td>
        </tr>
      `).join('')}
      <!-- TERBILANG DI DALAM TABLE, ROW TERAKHIR -->
      <tr>
        <td colspan="${hideSO ? '7' : '8'}" style="text-align: left; padding: 8px;">
          <div style="display: flex; align-items: flex-start; gap: 5px;">
            <div style="font-weight: 900; flex-shrink: 0;">Terbilang:</div>
            <div style="font-size: 12px; line-height: 1.5; font-style: italic; flex: 1; word-spacing: 2px; overflow-wrap: break-word; word-wrap: break-word;">${totalTerbilang}</div>
          </div>
        </td>
      </tr>
    </tbody>
  </table>

  <!-- FOOTER -->
  <div class="footer-container">
    <div class="footer-top">
      <div class="footer-left">
        <div class="notes-section">
          <div class="notes-label">Pesan:</div>
          <div class="notes-content">${inv.notes ?
      (() => {
        const notesDisplay = inv.notes.trim();
        if (notesDisplay.length === 0) {
          return '-';
        }
        
        // Split by "PO :" dan "DO :" untuk extract individual items
        const poMatches = notesDisplay.match(/PO\s*:\s*([^\s]+)/gi) || [];
        const doMatches = notesDisplay.match(/DO\s*:\s*([^\s]+)/gi) || [];
        
        if (poMatches.length > 0 || doMatches.length > 0) {
          // Render vertical list
          let html = '';
          poMatches.forEach((po: string) => {
            html += `<div style="margin: 2px 0;">${po}</div>`;
          });
          doMatches.forEach((do_: string) => {
            html += `<div style="margin: 2px 0;">${do_}</div>`;
          });
          return html;
        }
        
        return notesDisplay;
      })() :
      (soSpecNote || '-')
    }</div>
        </div>
      </div>

      <div class="footer-center">
        <div class="signature-label">Hormat Kami</div>
        <div class="signature-name">
          ${bom.tandaTangan || 'M Ali Audah'}
        </div>
      </div>

      <div class="footer-right">
        <table class="summary-table">
          <tr>
            <td>Subtotal:</td>
            <td>${subtotal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${(bom.dpPo || 0) > 0 ? `
          <tr>
            <td>DP:</td>
            <td>${(bom.dpPo || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          ${tax > 0 ? `
          <tr>
            <td>PPN(${bom.taxPercent || 11}%):</td>
            <td>${tax.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ` : ''}
          <tr class="summary-row-total summary-row-bold">
            <td>Total:</td>
            <td>${total.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr class="summary-row-total">
            <td>Sisa Akhir:</td>
            <td>${(total - (bom.dpPo || 0) - (bom.tunai || 0) - (bom.kredit || 0)).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        </table>
      </div>
    </div>
  </div>

</body>
</html>`;
}

/**
 * Generate invoice HTML with A4 page size override.
 * Wraps any template output and replaces the @page size to A4.
 */
export function generateInvoiceHtmlA4(params: any): string {
  const html = generateInvoiceHtml(params)
  // Replace 9.5in 11in page size with A4, and reset the negative margins
  return html
    .replace(/@page\s*\{[^}]*size:\s*9\.5in\s*11in;[^}]*\}/g, '@page { size: A4 portrait; margin: 10mm; }')
    .replace(/margin:\s*-\d+mm[^;]*;/g, 'margin: 0;')
    .replace(/padding:\s*0\s*2px\s*2mm\s*2px;/g, 'padding: 8mm 8mm 8mm 8mm;')
    .replace(/padding:\s*5mm\s*2px\s*2mm\s*2px;/g, 'padding: 8mm 8mm 8mm 8mm;')
}
