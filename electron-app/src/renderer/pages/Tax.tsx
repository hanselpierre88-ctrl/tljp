import { useState, useEffect } from 'react'
import { invoiceAPI, Invoice } from '@/api/invoice'
import { supplierPaymentAPI, SupplierPayment } from '@/api/supplierPayment'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'

type ActiveTab = 'summary' | 'keluaran' | 'masukan'
type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'

function getDateRange(dateFilter: DateFilter, dateFrom: string, dateTo: string) {
  const now = new Date(); const y = now.getFullYear(); const m = now.getMonth()
  if (dateFilter === 'this_month') {
    const lastDay = new Date(y, m + 1, 0).getDate()
    return { from: `${y}-${String(m+1).padStart(2,'0')}-01`, to: `${y}-${String(m+1).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}` }
  }
  if (dateFilter === 'last_month') {
    const lmy = m === 0 ? y-1 : y; const lm = m === 0 ? 12 : m
    const lastDay = new Date(lmy, lm, 0).getDate()
    return { from: `${lmy}-${String(lm).padStart(2,'0')}-01`, to: `${lmy}-${String(lm).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}` }
  }
  if (dateFilter === 'custom' && dateFrom && dateTo) return { from: dateFrom, to: dateTo }
  return {}
}

export const TaxPage = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary')
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [payments, setPayments] = useState<SupplierPayment[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  const [dateFilter, setDateFilter] = useState<DateFilter>('this_month')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  // Detail search
  const [keluaranSearch, setKeluaranSearch] = useState('')
  const [masukanSearch, setMasukanSearch] = useState('')

  useEffect(() => { loadAll() }, [dateFilter, dateFrom, dateTo])

  const loadAll = async () => {
    try {
      setIsLoading(true)
      const { from, to } = getDateRange(dateFilter, dateFrom, dateTo)
      const [invResult, payResult] = await Promise.all([
        invoiceAPI.exportAll(undefined, from, to),
        supplierPaymentAPI.exportAll(undefined, from, to),
      ])
      setInvoices(invResult)
      setPayments(payResult)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  // ── Computed ─────────────────────────────────────────────
  const totalPPNKeluaran = invoices.reduce((s, inv) => s + (inv.tax || 0), 0)
  const totalDPPKeluaran = invoices.reduce((s, inv) => s + (inv.subtotal || 0), 0)

  const totalPPNMasukan = payments.reduce((s, p) => s + (p.tax_amount || 0), 0)
  const totalDPPMasukan = payments.reduce((s, p) => s + (p.total_amount - (p.tax_amount || 0) + (p.withholding_tax || 0) || 0), 0)
  const totalPPh23 = payments.reduce((s, p) => s + (p.withholding_tax || 0), 0)
  const netPPN = totalPPNKeluaran - totalPPNMasukan

  const filteredKeluaran = invoices.filter(inv =>
    (inv.tax || 0) > 0 &&
    (!keluaranSearch || inv.invoice_no.toLowerCase().includes(keluaranSearch.toLowerCase()) || inv.customer_name.toLowerCase().includes(keluaranSearch.toLowerCase()))
  )

  const filteredMasukan = payments.filter(p =>
    ((p.tax_amount || 0) > 0 || (p.withholding_tax || 0) > 0) &&
    (!masukanSearch || p.payment_no.toLowerCase().includes(masukanSearch.toLowerCase()) || p.supplier.toLowerCase().includes(masukanSearch.toLowerCase()))
  )

  const fmtRp = (n: number) => `Rp ${(n || 0).toLocaleString('id-ID')}`
  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('id-ID') : '-'

  const handleExportKeluaran = () => {
    const ws = XLSX.utils.json_to_sheet(filteredKeluaran.map((inv, i) => ({
      'NO': i+1, 'Invoice No': inv.invoice_no, 'Tanggal': inv.invoice_date,
      'Customer': inv.customer_name, 'NPWP Customer': inv.customer_npwp,
      'DPP': inv.subtotal, 'PPN (11%)': inv.tax, 'Total': inv.total,
    })))
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'PPN Keluaran')
    XLSX.writeFile(wb, `ppn_keluaran_${new Date().toISOString().split('T')[0]}.xlsx`)
  }

  const handleExportMasukan = () => {
    const ws = XLSX.utils.json_to_sheet(filteredMasukan.map((p, i) => ({
      'NO': i+1, 'Payment No': p.payment_no, 'Tanggal': p.payment_date,
      'Supplier': p.supplier, 'No Faktur Pajak': p.tax_invoice_no,
      'DPP': p.total_amount - (p.tax_amount || 0) + (p.withholding_tax || 0),
      'PPN Masukan': p.tax_amount || 0, 'PPh 23': p.withholding_tax || 0,
      'Total Bayar': p.total_amount,
    })))
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'PPN Masukan')
    XLSX.writeFile(wb, `ppn_masukan_${new Date().toISOString().split('T')[0]}.xlsx`)
  }

  const DateFilters = () => (
    <>
      <select value={dateFilter} onChange={e => setDateFilter(e.target.value as DateFilter)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
        <option value="all">All Dates</option>
        <option value="this_month">This Month</option>
        <option value="last_month">Last Month</option>
        <option value="custom">Custom</option>
      </select>
      {dateFilter === 'custom' && (
        <>
          <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
          <span className="text-gray-400 text-sm">–</span>
          <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm w-36" />
        </>
      )}
    </>
  )

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            {(['summary', 'keluaran', 'masukan'] as ActiveTab[]).map(tab => (
              <button key={tab} onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 text-sm font-medium transition-colors capitalize ${activeTab === tab ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>
                {tab === 'summary' ? 'Summary' : tab === 'keluaran' ? 'PPN Keluaran' : 'PPN Masukan'}
              </button>
            ))}
          </div>
          <DateFilters />
          {activeTab === 'keluaran' && (
            <input type="text" value={keluaranSearch} onChange={e => setKeluaranSearch(e.target.value)}
              placeholder="Search invoice, customer..." className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          )}
          {activeTab === 'masukan' && (
            <input type="text" value={masukanSearch} onChange={e => setMasukanSearch(e.target.value)}
              placeholder="Search payment, supplier..." className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm" />
          )}
        </div>
      }
      actions={
        <div className="flex items-center gap-2">
          <button onClick={loadAll} className="btn btn-secondary text-sm">🔄 Refresh</button>
          {activeTab === 'keluaran' && <button onClick={handleExportKeluaran} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>}
          {activeTab === 'masukan' && <button onClick={handleExportMasukan} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>}
        </div>
      }
    >
      {/* ── SUMMARY TAB ─────────────────────────────────── */}
      {activeTab === 'summary' && (
        <div className="p-4 space-y-6">
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-4">
            {/* PPN Keluaran */}
            <div className="border rounded-xl p-4 space-y-3">
              <h3 className="font-semibold text-sm text-gray-700 border-b pb-2">PPN Keluaran (Output Tax)</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Jumlah Invoice</span><span className="font-medium">{invoices.filter(i => (i.tax || 0) > 0).length} invoice</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Total DPP</span><span>{fmtRp(totalDPPKeluaran)}</span></div>
                <div className="flex justify-between text-blue-700 font-semibold border-t pt-2"><span>Total PPN Keluaran</span><span>{fmtRp(totalPPNKeluaran)}</span></div>
              </div>
            </div>

            {/* PPN Masukan */}
            <div className="border rounded-xl p-4 space-y-3">
              <h3 className="font-semibold text-sm text-gray-700 border-b pb-2">PPN Masukan (Input Tax)</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Jumlah Payment</span><span className="font-medium">{payments.filter(p => (p.tax_amount || 0) > 0).length} payment</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Total DPP</span><span>{fmtRp(totalDPPMasukan)}</span></div>
                <div className="flex justify-between text-purple-700 font-semibold border-t pt-2"><span>Total PPN Masukan</span><span>{fmtRp(totalPPNMasukan)}</span></div>
                <div className="flex justify-between text-orange-700"><span>Total PPh 23</span><span>{fmtRp(totalPPh23)}</span></div>
              </div>
            </div>
          </div>

          {/* Net PPN */}
          <div className={`border-2 rounded-xl p-5 ${netPPN >= 0 ? 'border-red-300 bg-red-50' : 'border-green-300 bg-green-50'}`}>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm text-gray-600 mb-1">
                  {netPPN >= 0 ? '⚠️ PPN Kurang Bayar (harus disetor ke DJP)' : '✅ PPN Lebih Bayar (dapat dikreditkan/restitusi)'}
                </div>
                <div className="text-xs text-gray-500">PPN Keluaran − PPN Masukan = {fmtRp(totalPPNKeluaran)} − {fmtRp(totalPPNMasukan)}</div>
              </div>
              <div className={`text-2xl font-bold ${netPPN >= 0 ? 'text-red-700' : 'text-green-700'}`}>
                {netPPN >= 0 ? '' : '+'}{fmtRp(Math.abs(netPPN))}
              </div>
            </div>
          </div>

          {/* Monthly breakdown */}
          {invoices.length > 0 && (
            <div className="border rounded-xl overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-600 border-b">Rekap per Bulan</div>
              <table className="w-full text-xs">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="px-3 py-2 text-left">Bulan</th>
                    <th className="px-3 py-2 text-right">PPN Keluaran</th>
                    <th className="px-3 py-2 text-right">PPN Masukan</th>
                    <th className="px-3 py-2 text-right">PPh 23</th>
                    <th className="px-3 py-2 text-right">Net PPN</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const monthMap = new Map<string, { keluaran: number; masukan: number; pph: number }>()
                    invoices.forEach(inv => {
                      const key = inv.invoice_date?.substring(0, 7) || ''
                      if (!monthMap.has(key)) monthMap.set(key, { keluaran: 0, masukan: 0, pph: 0 })
                      monthMap.get(key)!.keluaran += inv.tax || 0
                    })
                    payments.forEach(p => {
                      const key = p.payment_date?.substring(0, 7) || ''
                      if (!monthMap.has(key)) monthMap.set(key, { keluaran: 0, masukan: 0, pph: 0 })
                      monthMap.get(key)!.masukan += p.tax_amount || 0
                      monthMap.get(key)!.pph += p.withholding_tax || 0
                    })
                    return Array.from(monthMap.entries()).sort((a, b) => b[0].localeCompare(a[0])).map(([month, v]) => {
                      const net = v.keluaran - v.masukan
                      const [y, m] = month.split('-')
                      const label = new Date(parseInt(y), parseInt(m) - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
                      return (
                        <tr key={month} className="border-t hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium">{label}</td>
                          <td className="px-3 py-2 text-right text-blue-700">{fmtRp(v.keluaran)}</td>
                          <td className="px-3 py-2 text-right text-purple-700">{fmtRp(v.masukan)}</td>
                          <td className="px-3 py-2 text-right text-orange-700">{fmtRp(v.pph)}</td>
                          <td className={`px-3 py-2 text-right font-semibold ${net >= 0 ? 'text-red-700' : 'text-green-700'}`}>{fmtRp(Math.abs(net))} {net >= 0 ? '(KB)' : '(LB)'}</td>
                        </tr>
                      )
                    })
                  })()}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── PPN KELUARAN TAB ─────────────────────────────── */}
      {activeTab === 'keluaran' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-7">NO</th>
                <th className="w-36">INVOICE NO</th>
                <th className="w-20">TANGGAL</th>
                <th className="w-44">CUSTOMER</th>
                <th className="w-36">NPWP CUSTOMER</th>
                <th className="w-28 text-right">DPP</th>
                <th className="w-24 text-right">PPN (11%)</th>
                <th className="w-28 text-right">TOTAL INVOICE</th>
              </tr>
            </thead>
            <tbody>
              {filteredKeluaran.map((inv, idx) => (
                <tr key={inv.id}>
                  <td className="w-7 text-xs">{idx + 1}</td>
                  <td className="w-36 truncate text-xs font-medium text-blue-700" title={inv.invoice_no}>{inv.invoice_no}</td>
                  <td className="w-20 text-xs">{fmt(inv.invoice_date)}</td>
                  <td className="w-44 truncate text-xs" title={inv.customer_name}>{inv.customer_name}</td>
                  <td className="w-36 text-xs">{inv.customer_npwp || '-'}</td>
                  <td className="w-28 text-right text-xs">{fmtRp(inv.subtotal)}</td>
                  <td className="w-24 text-right text-xs font-semibold text-blue-700">{fmtRp(inv.tax)}</td>
                  <td className="w-28 text-right text-xs font-semibold">{fmtRp(inv.total)}</td>
                </tr>
              ))}
              {filteredKeluaran.length === 0 && !isLoading && (
                <tr><td colSpan={8} className="text-center py-8 text-gray-400">Tidak ada data PPN Keluaran</td></tr>
              )}
            </tbody>
            {filteredKeluaran.length > 0 && (
              <tfoot className="bg-gray-50 font-semibold text-xs border-t-2">
                <tr>
                  <td colSpan={5} className="px-2 py-2 text-right">TOTAL</td>
                  <td className="px-2 py-2 text-right">{fmtRp(filteredKeluaran.reduce((s, i) => s + (i.subtotal || 0), 0))}</td>
                  <td className="px-2 py-2 text-right text-blue-700">{fmtRp(filteredKeluaran.reduce((s, i) => s + (i.tax || 0), 0))}</td>
                  <td className="px-2 py-2 text-right">{fmtRp(filteredKeluaran.reduce((s, i) => s + (i.total || 0), 0))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {/* ── PPN MASUKAN TAB ──────────────────────────────── */}
      {activeTab === 'masukan' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-7">NO</th>
                <th className="w-36">PAYMENT NO</th>
                <th className="w-20">TANGGAL</th>
                <th className="w-44">SUPPLIER</th>
                <th className="w-36">NO FAKTUR PAJAK</th>
                <th className="w-28 text-right">DPP</th>
                <th className="w-24 text-right">PPN MASUKAN</th>
                <th className="w-24 text-right">PPh 23</th>
                <th className="w-28 text-right">TOTAL BAYAR</th>
              </tr>
            </thead>
            <tbody>
              {filteredMasukan.map((p, idx) => {
                const dpp = p.total_amount - (p.tax_amount || 0) + (p.withholding_tax || 0)
                return (
                  <tr key={p.id}>
                    <td className="w-7 text-xs">{idx + 1}</td>
                    <td className="w-36 truncate text-xs font-medium text-blue-700" title={p.payment_no}>{p.payment_no}</td>
                    <td className="w-20 text-xs">{fmt(p.payment_date)}</td>
                    <td className="w-44 truncate text-xs" title={p.supplier}>{p.supplier}</td>
                    <td className="w-36 text-xs">{p.tax_invoice_no || '-'}</td>
                    <td className="w-28 text-right text-xs">{fmtRp(dpp)}</td>
                    <td className="w-24 text-right text-xs font-semibold text-purple-700">{fmtRp(p.tax_amount || 0)}</td>
                    <td className="w-24 text-right text-xs text-orange-700">{fmtRp(p.withholding_tax || 0)}</td>
                    <td className="w-28 text-right text-xs font-semibold">{fmtRp(p.total_amount)}</td>
                  </tr>
                )
              })}
              {filteredMasukan.length === 0 && !isLoading && (
                <tr><td colSpan={9} className="text-center py-8 text-gray-400">Tidak ada data PPN Masukan</td></tr>
              )}
            </tbody>
            {filteredMasukan.length > 0 && (
              <tfoot className="bg-gray-50 font-semibold text-xs border-t-2">
                <tr>
                  <td colSpan={5} className="px-2 py-2 text-right">TOTAL</td>
                  <td className="px-2 py-2 text-right">{fmtRp(filteredMasukan.reduce((s, p) => s + p.total_amount - (p.tax_amount || 0) + (p.withholding_tax || 0), 0))}</td>
                  <td className="px-2 py-2 text-right text-purple-700">{fmtRp(filteredMasukan.reduce((s, p) => s + (p.tax_amount || 0), 0))}</td>
                  <td className="px-2 py-2 text-right text-orange-700">{fmtRp(filteredMasukan.reduce((s, p) => s + (p.withholding_tax || 0), 0))}</td>
                  <td className="px-2 py-2 text-right">{fmtRp(filteredMasukan.reduce((s, p) => s + p.total_amount, 0))}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
