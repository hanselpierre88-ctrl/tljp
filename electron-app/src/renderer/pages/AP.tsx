import { useState, useEffect } from 'react'
import { purchaseOrderAPI, PurchaseOrder } from '@/api/purchaseOrder'
import { supplierPaymentAPI, SupplierPayment } from '@/api/supplierPayment'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'

// ── Aging helpers ────────────────────────────────────────────
type AgingBucket = 'current' | '1-30' | '31-60' | '61-90' | '>90'

/** AP due date = receipt_date + top_days (or created_at + top_days if no receipt) */
function getDueDate(po: PurchaseOrder): string | null {
  const base = po.receipt_date || po.created_at?.split('T')[0]
  if (!base || !po.top_days) return null
  const d = new Date(base)
  d.setDate(d.getDate() + (po.top_days || 30))
  return d.toISOString().split('T')[0]
}

function getAgingBucket(dueDateStr: string | null): AgingBucket {
  if (!dueDateStr) return 'current'
  const today = new Date(); today.setHours(0,0,0,0)
  const due = new Date(dueDateStr); due.setHours(0,0,0,0)
  const days = Math.floor((today.getTime() - due.getTime()) / 86400000)
  if (days <= 0) return 'current'
  if (days <= 30) return '1-30'
  if (days <= 60) return '31-60'
  if (days <= 90) return '61-90'
  return '>90'
}

function getDaysOverdue(dueDateStr: string | null): number {
  if (!dueDateStr) return 0
  const today = new Date(); today.setHours(0,0,0,0)
  const due = new Date(dueDateStr); due.setHours(0,0,0,0)
  return Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86400000))
}

const AGING_COLORS: Record<AgingBucket, string> = {
  'current': 'bg-green-100 text-green-700',
  '1-30':    'bg-yellow-100 text-yellow-700',
  '31-60':   'bg-orange-100 text-orange-700',
  '61-90':   'bg-red-100 text-red-700',
  '>90':     'bg-red-200 text-red-900',
}

// ── Supplier summary ─────────────────────────────────────────
interface SupplierAP {
  supplier: string
  total_po: number
  total_paid: number
  outstanding: number
  current: number
  d1_30: number
  d31_60: number
  d61_90: number
  d90plus: number
  po_count: number
  oldest_due: string | null
}

function buildSupplierSummary(pos: PurchaseOrder[]): SupplierAP[] {
  const map = new Map<string, SupplierAP>()
  for (const po of pos) {
    const key = po.supplier?.trim() || '(No Supplier)'
    if (!map.has(key)) map.set(key, { supplier: key, total_po: 0, total_paid: 0, outstanding: 0, current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, po_count: 0, oldest_due: null })
    const row = map.get(key)!
    const outstanding = (po.total || 0) - (po.paid_amount || 0)
    row.total_po += po.total || 0
    row.total_paid += po.paid_amount || 0
    row.outstanding += outstanding
    row.po_count++
    if (outstanding > 0) {
      const due = getDueDate(po)
      const bucket = getAgingBucket(due)
      if (bucket === 'current') row.current += outstanding
      else if (bucket === '1-30') row.d1_30 += outstanding
      else if (bucket === '31-60') row.d31_60 += outstanding
      else if (bucket === '61-90') row.d61_90 += outstanding
      else row.d90plus += outstanding
      if (due && (!row.oldest_due || due < row.oldest_due)) row.oldest_due = due
    }
  }
  return Array.from(map.values()).sort((a, b) => b.outstanding - a.outstanding)
}

export const APPage = () => {
  type ActiveTab = 'summary' | 'detail'
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary')
  const [allPOs, setAllPOs] = useState<PurchaseOrder[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [payStatusFilter, setPayStatusFilter] = useState<'unpaid' | 'paid' | 'all'>('unpaid')

  // Summary
  const [summarySearch, setSummarySearch] = useState('')
  const [expandedSupplier, setExpandedSupplier] = useState<string | null>(null)

  // Detail
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const rowsPerPage = 20
  const [agingFilter, setAgingFilter] = useState<AgingBucket | 'all'>('all')
  const [supplierFilter, setSupplierFilter] = useState('all')

  useEffect(() => { loadAll() }, [dateFilter, dateFrom, dateTo, payStatusFilter])

  const loadAll = async () => {
    try {
      setIsLoading(true)
      const getRange = () => {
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
      const { from, to } = getRange()

      // Load CLOSED POs + all supplier payments to compute paid_amount per PO
      const [poResult, payments] = await Promise.all([
        purchaseOrderAPI.exportAll(undefined, from, to, 'CLOSED'),
        supplierPaymentAPI.exportAll(),
      ])

      // Build paid map: po_number -> total paid across all payments
      const paidMap = new Map<string, number>()
      for (const p of payments) {
        for (const item of (p.po_items || [])) {
          paidMap.set(item.po_number, (paidMap.get(item.po_number) || 0) + (item.amount_paid || 0))
        }
      }

      // Enrich POs with computed paid_amount and payment_status
      const enriched = poResult.map(po => {
        const paid = paidMap.get(po.po_number) || 0
        const outstanding = (po.total || 0) - paid
        const payment_status = paid <= 0 ? 'UNPAID' : outstanding <= 0 ? 'PAID' : 'PARTIAL'
        return { ...po, paid_amount: paid, payment_status }
      })

      const filtered = payStatusFilter === 'unpaid'
        ? enriched.filter(po => po.payment_status !== 'PAID')
        : payStatusFilter === 'paid'
        ? enriched.filter(po => po.payment_status === 'PAID')
        : enriched

      setAllPOs(filtered)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  // ── Derived ──────────────────────────────────────────────
  const supplierSummary = buildSupplierSummary(allPOs)
  const uniqueSuppliers = Array.from(new Set(allPOs.map(p => p.supplier).filter(Boolean))).sort()

  const filteredSummary = summarySearch
    ? supplierSummary.filter(r => r.supplier.toLowerCase().includes(summarySearch.toLowerCase()))
    : supplierSummary

  const filteredDetail = allPOs.filter(po => {
    const outstanding = (po.total || 0) - (po.paid_amount || 0)
    if (payStatusFilter === 'unpaid' && outstanding <= 0) return false
    const due = getDueDate(po)
    if (agingFilter !== 'all' && getAgingBucket(due) !== agingFilter) return false
    if (supplierFilter !== 'all' && po.supplier !== supplierFilter) return false
    if (searchQuery && !po.po_number.toLowerCase().includes(searchQuery.toLowerCase()) && !(po.supplier || '').toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  }).sort((a, b) => getDaysOverdue(getDueDate(b)) - getDaysOverdue(getDueDate(a)))

  const totalPages = Math.ceil(filteredDetail.length / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const pagedDetail = filteredDetail.slice(startIndex, startIndex + rowsPerPage)

  const grandOutstanding = supplierSummary.reduce((s, r) => s + r.outstanding, 0)
  const grandPaid = supplierSummary.reduce((s, r) => s + r.total_paid, 0)
  const grandCurrent = supplierSummary.reduce((s, r) => s + r.current, 0)
  const grand1_30 = supplierSummary.reduce((s, r) => s + r.d1_30, 0)
  const grand31_60 = supplierSummary.reduce((s, r) => s + r.d31_60, 0)
  const grand61_90 = supplierSummary.reduce((s, r) => s + r.d61_90, 0)
  const grand90plus = supplierSummary.reduce((s, r) => s + r.d90plus, 0)

  const fmtRp = (n: number) => `Rp ${(n || 0).toLocaleString('id-ID')}`
  const fmt = (d: string | null | undefined) => d ? new Date(d).toLocaleDateString('id-ID') : '-'

  const handleExport = () => {
    const rows = filteredDetail.map((po, i) => {
      const due = getDueDate(po)
      return {
        'NO': i+1, 'PO Number': po.po_number, 'Supplier': po.supplier,
        'Material': po.material_item, 'PO Total': po.total,
        'Paid': po.paid_amount || 0, 'Outstanding': (po.total || 0) - (po.paid_amount || 0),
        'Receipt Date': po.receipt_date || '', 'Due Date': due || '',
        'Days Overdue': getDaysOverdue(due), 'Aging': getAgingBucket(due),
        'Payment Terms': po.payment_terms, 'TOP Days': po.top_days,
        'Pay Status': (po as any).payment_status || 'UNPAID',
      }
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'AP')
    XLSX.writeFile(wb, `ap_${new Date().toISOString().split('T')[0]}.xlsx`)
  }

  return (
    <TableLayout title=""
      searchBar={
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="flex border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            <button onClick={() => setActiveTab('summary')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'summary' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Summary</button>
            <button onClick={() => setActiveTab('detail')} className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'detail' ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 hover:bg-gray-50'}`}>Detail</button>
          </div>
          {/* Shared filters */}
          <select value={payStatusFilter} onChange={e => setPayStatusFilter(e.target.value as any)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28">
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="all">All</option>
          </select>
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
          {activeTab === 'detail' && <>
            <div className="flex-1 min-w-0">
              <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search PO Number, Supplier..." />
            </div>
            <select value={supplierFilter} onChange={e => { setSupplierFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-40">
              <option value="all">All Suppliers</option>
              {uniqueSuppliers.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={agingFilter} onChange={e => { setAgingFilter(e.target.value as any); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-32">
              <option value="all">All Aging</option>
              <option value="current">Current</option>
              <option value="1-30">1-30 days</option>
              <option value="31-60">31-60 days</option>
              <option value="61-90">61-90 days</option>
              <option value=">90">&gt;90 days</option>
            </select>
          </>}
        </div>
      }
      actions={
        <div className="flex items-center gap-2">
          <button onClick={loadAll} className="btn btn-secondary text-sm">🔄 Refresh</button>
          {activeTab === 'detail' && <button onClick={handleExport} className="btn btn-secondary flex items-center gap-2"><Download size={18} /> Export</button>}
        </div>
      }
      pagination={activeTab === 'detail' ? <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={filteredDetail.length} startIndex={startIndex} endIndex={Math.min(startIndex + rowsPerPage, filteredDetail.length)} onPageChange={setCurrentPage} /> : undefined}
    >
      {/* ── SUMMARY TAB ─────────────────────────────────── */}
      {activeTab === 'summary' && (
        <div className="flex flex-col h-full">
          {/* Cards */}
          <div className="grid grid-cols-7 gap-3 p-4 flex-shrink-0 border-b">
            {[
              { label: 'Total Outstanding', value: grandOutstanding, color: 'text-red-700' },
              { label: 'Total Paid', value: grandPaid, color: 'text-green-700' },
              { label: 'Current', value: grandCurrent, color: 'text-green-600' },
              { label: '1-30 Days', value: grand1_30, color: 'text-yellow-700' },
              { label: '31-60 Days', value: grand31_60, color: 'text-orange-700' },
              { label: '61-90 Days', value: grand61_90, color: 'text-red-600' },
              { label: '>90 Days', value: grand90plus, color: 'text-red-900' },
            ].map(card => (
              <div key={card.label} className="bg-white border rounded-lg p-3">
                <div className="text-xs text-gray-500 mb-1">{card.label}</div>
                <div className={`text-sm font-bold ${card.color}`}>{fmtRp(card.value)}</div>
              </div>
            ))}
          </div>

          {/* Search */}
          <div className="px-4 py-2 border-b flex-shrink-0">
            <input type="text" value={summarySearch} onChange={e => setSummarySearch(e.target.value)}
              placeholder="Search supplier..." className="w-64 px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          </div>

          {/* Table */}
          <div className="table-container flex-1">
            <table className="table table-fixed w-full">
              <thead>
                <tr>
                  <th className="w-7"></th>
                  <th className="w-48">SUPPLIER</th>
                  <th className="w-12 text-center">POs</th>
                  <th className="w-28 text-right">TOTAL PO</th>
                  <th className="w-24 text-right">PAID</th>
                  <th className="w-28 text-right">OUTSTANDING</th>
                  <th className="w-24 text-right">CURRENT</th>
                  <th className="w-24 text-right">1-30D</th>
                  <th className="w-24 text-right">31-60D</th>
                  <th className="w-24 text-right">61-90D</th>
                  <th className="w-24 text-right">&gt;90D</th>
                  <th className="w-20">OLDEST DUE</th>
                </tr>
              </thead>
              <tbody>
                {filteredSummary.map(row => (
                  <>
                    <tr key={row.supplier} className="cursor-pointer hover:bg-gray-50" onClick={() => setExpandedSupplier(expandedSupplier === row.supplier ? null : row.supplier)}>
                      <td className="w-7 text-center text-gray-400 text-xs">{expandedSupplier === row.supplier ? '▼' : '▶'}</td>
                      <td className="w-48 truncate text-xs font-medium" title={row.supplier}>{row.supplier}</td>
                      <td className="w-12 text-center text-xs">{row.po_count}</td>
                      <td className="w-28 text-right text-xs">{fmtRp(row.total_po)}</td>
                      <td className="w-24 text-right text-xs text-green-700">{fmtRp(row.total_paid)}</td>
                      <td className="w-28 text-right text-xs font-semibold text-red-700">{fmtRp(row.outstanding)}</td>
                      <td className="w-24 text-right text-xs text-green-600">{row.current > 0 ? fmtRp(row.current) : '-'}</td>
                      <td className="w-24 text-right text-xs text-yellow-700">{row.d1_30 > 0 ? fmtRp(row.d1_30) : '-'}</td>
                      <td className="w-24 text-right text-xs text-orange-700">{row.d31_60 > 0 ? fmtRp(row.d31_60) : '-'}</td>
                      <td className="w-24 text-right text-xs text-red-600">{row.d61_90 > 0 ? fmtRp(row.d61_90) : '-'}</td>
                      <td className="w-24 text-right text-xs font-semibold text-red-900">{row.d90plus > 0 ? fmtRp(row.d90plus) : '-'}</td>
                      <td className="w-20 text-xs">{fmt(row.oldest_due)}</td>
                    </tr>
                    {expandedSupplier === row.supplier && allPOs
                      .filter(po => po.supplier === row.supplier && (po.total || 0) - (po.paid_amount || 0) > 0)
                      .map(po => {
                        const due = getDueDate(po)
                        const outstanding = (po.total || 0) - (po.paid_amount || 0)
                        return (
                          <tr key={po.id} className="bg-orange-50 text-xs">
                            <td></td>
                            <td className="pl-4 text-blue-700 font-medium truncate" title={po.po_number}>{po.po_number}</td>
                            <td className="text-center text-gray-500">{fmt(po.receipt_date)}</td>
                            <td className="text-right">{fmtRp(po.total)}</td>
                            <td className="text-right text-green-700">{fmtRp(po.paid_amount || 0)}</td>
                            <td className="text-right font-semibold text-red-700">{fmtRp(outstanding)}</td>
                            <td colSpan={4} className="text-center">
                              <span className={`px-1.5 py-0.5 rounded text-xs ${AGING_COLORS[getAgingBucket(due)]}`}>
                                {getAgingBucket(due) === 'current' ? 'Current' : `${getDaysOverdue(due)}d overdue`}
                              </span>
                            </td>
                            <td className="text-xs">{fmt(due)}</td>
                            <td className="text-center">
                              <span className={`px-1.5 py-0.5 rounded text-xs ${(po as any).payment_status === 'PARTIAL' ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-red-700'}`}>
                                {(po as any).payment_status || 'UNPAID'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                  </>
                ))}
                {filteredSummary.length === 0 && !isLoading && (
                  <tr><td colSpan={12} className="text-center py-8 text-gray-400">No outstanding AP</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── DETAIL TAB ──────────────────────────────────── */}
      {activeTab === 'detail' && (
        <div className="table-container">
          <table className="table table-fixed w-full">
            <thead>
              <tr>
                <th className="w-7">NO</th>
                <th className="w-32">PO NUMBER</th>
                <th className="w-20">RECEIPT DATE</th>
                <th className="w-20">DUE DATE</th>
                <th className="w-40">SUPPLIER</th>
                <th className="w-36">MATERIAL</th>
                <th className="w-24 text-right">PO TOTAL</th>
                <th className="w-24 text-right">PAID</th>
                <th className="w-24 text-right">OUTSTANDING</th>
                <th className="w-20">AGING</th>
                <th className="w-20">DAYS OVR</th>
                <th className="w-20">PAY STATUS</th>
              </tr>
            </thead>
            <tbody>
              {pagedDetail.map((po, idx) => {
                const due = getDueDate(po)
                const outstanding = (po.total || 0) - (po.paid_amount || 0)
                const bucket = getAgingBucket(due)
                const daysOverdue = getDaysOverdue(due)
                return (
                  <tr key={po.id} className={daysOverdue > 60 ? 'bg-red-50' : daysOverdue > 30 ? 'bg-orange-50' : ''}>
                    <td className="w-7 text-xs">{startIndex + idx + 1}</td>
                    <td className="w-32 truncate text-xs font-medium text-blue-700" title={po.po_number}>{po.po_number}</td>
                    <td className="w-20 text-xs">{fmt(po.receipt_date)}</td>
                    <td className="w-20 text-xs">{fmt(due)}</td>
                    <td className="w-40 truncate text-xs font-medium" title={po.supplier}>{po.supplier}</td>
                    <td className="w-36 truncate text-xs" title={po.material_item}>{po.material_item}</td>
                    <td className="w-24 text-right text-xs">{fmtRp(po.total)}</td>
                    <td className="w-24 text-right text-xs text-green-700">{fmtRp(po.paid_amount || 0)}</td>
                    <td className="w-24 text-right text-xs font-semibold text-red-700">{fmtRp(outstanding)}</td>
                    <td className="w-20"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${AGING_COLORS[bucket]}`}>{bucket === 'current' ? 'Current' : bucket}</span></td>
                    <td className="w-20 text-xs text-center">{daysOverdue > 0 ? <span className="text-red-600 font-medium">{daysOverdue}d</span> : <span className="text-green-600">-</span>}</td>
                    <td className="w-20">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${(po as any).payment_status === 'PAID' ? 'bg-green-100 text-green-700' : (po as any).payment_status === 'PARTIAL' ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-red-700'}`}>
                        {(po as any).payment_status || 'UNPAID'}
                      </span>
                    </td>
                  </tr>
                )
              })}
              {pagedDetail.length === 0 && !isLoading && (
                <tr><td colSpan={12} className="text-center py-8 text-gray-400">No AP records found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
