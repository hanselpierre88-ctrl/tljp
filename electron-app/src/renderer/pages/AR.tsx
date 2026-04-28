import { useState, useEffect } from 'react'
import { invoiceAPI, Invoice, InvoicePayment } from '@/api/invoice'
import { TableLayout } from '@/renderer/components/Layout/TableLayout'
import { SearchBar } from '@/renderer/components/Common/SearchBar'
import { Pagination } from '@/renderer/components/Common/Pagination'
import { Toast } from '@/renderer/components/Common/Toast'
import { BaseDialog } from '@/renderer/components/Dialog/BaseDialog'
import { Download } from 'lucide-react'
import * as XLSX from 'xlsx'

// ── Aging buckets ────────────────────────────────────────────
type AgingBucket = 'current' | '1-30' | '31-60' | '61-90' | '>90'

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
  'current':  'bg-green-100 text-green-700',
  '1-30':     'bg-yellow-100 text-yellow-700',
  '31-60':    'bg-orange-100 text-orange-700',
  '61-90':    'bg-red-100 text-red-700',
  '>90':      'bg-red-200 text-red-900',
}

// ── Customer summary row ─────────────────────────────────────
interface CustomerAR {
  customer_name: string
  total_invoiced: number
  total_paid: number
  outstanding: number
  current: number
  d1_30: number
  d31_60: number
  d61_90: number
  d90plus: number
  invoice_count: number
  oldest_due: string | null
}

function buildCustomerSummary(invoices: Invoice[]): CustomerAR[] {
  const map = new Map<string, CustomerAR>()
  for (const inv of invoices) {
    if (!map.has(inv.customer_name)) {
      map.set(inv.customer_name, { customer_name: inv.customer_name, total_invoiced: 0, total_paid: 0, outstanding: 0, current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, invoice_count: 0, oldest_due: null })
    }
    const row = map.get(inv.customer_name)!
    const outstanding = inv.total - (inv.paid_amount || 0)
    row.total_invoiced += inv.total
    row.total_paid += inv.paid_amount || 0
    row.outstanding += outstanding
    row.invoice_count++
    if (outstanding > 0) {
      const bucket = getAgingBucket(inv.due_date)
      if (bucket === 'current') row.current += outstanding
      else if (bucket === '1-30') row.d1_30 += outstanding
      else if (bucket === '31-60') row.d31_60 += outstanding
      else if (bucket === '61-90') row.d61_90 += outstanding
      else row.d90plus += outstanding
      if (inv.due_date && (!row.oldest_due || inv.due_date < row.oldest_due)) row.oldest_due = inv.due_date
    }
  }
  return Array.from(map.values()).sort((a, b) => b.outstanding - a.outstanding)
}

export const ARPage = () => {
  type ActiveTab = 'summary' | 'detail'
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary')
  const [allInvoices, setAllInvoices] = useState<Invoice[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null)

  // Detail tab state
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage] = useState(20)
  const [agingFilter, setAgingFilter] = useState<AgingBucket | 'all'>('all')
  const [customerFilter, setCustomerFilter] = useState('all')

  // Summary expand
  type DateFilter = 'all' | 'this_month' | 'last_month' | 'custom'
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'CLOSED' | 'all'>('OPEN')

  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null)
  const [summarySearch, setSummarySearch] = useState('')

  // Payment dialog (reuse from invoice)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null)
  const [paymentForm, setPaymentForm] = useState({ payment_date: new Date().toISOString().split('T')[0], amount: 0, method: 'Transfer', reference: '', notes: '' })
  const [paymentFile, setPaymentFile] = useState<File | null>(null)
  const [isRecordingPayment, setIsRecordingPayment] = useState(false)

  useEffect(() => { loadAll() }, [dateFilter, dateFrom, dateTo, statusFilter])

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
      const result = await invoiceAPI.exportAll(undefined, from, to, statusFilter !== 'all' ? statusFilter : undefined)
      setAllInvoices(result)
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsLoading(false) }
  }

  // ── Derived data ─────────────────────────────────────────
  const customerSummary = buildCustomerSummary(allInvoices)
  const uniqueCustomers = Array.from(new Set(allInvoices.map(i => i.customer_name))).sort()

  const filteredDetail = allInvoices.filter(inv => {
    const outstanding = inv.total - (inv.paid_amount || 0)
    if (outstanding <= 0) return false
    if (agingFilter !== 'all' && getAgingBucket(inv.due_date) !== agingFilter) return false
    if (customerFilter !== 'all' && inv.customer_name !== customerFilter) return false
    if (searchQuery && !inv.invoice_no.toLowerCase().includes(searchQuery.toLowerCase()) && !inv.customer_name.toLowerCase().includes(searchQuery.toLowerCase())) return false
    return true
  }).sort((a, b) => getDaysOverdue(b.due_date) - getDaysOverdue(a.due_date))

  const totalPages = Math.ceil(filteredDetail.length / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const pagedDetail = filteredDetail.slice(startIndex, startIndex + rowsPerPage)

  // Grand totals
  const grandOutstanding = customerSummary.reduce((s, r) => s + r.outstanding, 0)
  const grandPaid = customerSummary.reduce((s, r) => s + r.total_paid, 0)
  const grandCurrent = customerSummary.reduce((s, r) => s + r.current, 0)
  const grand1_30 = customerSummary.reduce((s, r) => s + r.d1_30, 0)
  const grand31_60 = customerSummary.reduce((s, r) => s + r.d31_60, 0)
  const grand61_90 = customerSummary.reduce((s, r) => s + r.d61_90, 0)
  const grand90plus = customerSummary.reduce((s, r) => s + r.d90plus, 0)

  const filteredSummary = summarySearch
    ? customerSummary.filter(r => r.customer_name.toLowerCase().includes(summarySearch.toLowerCase()))
    : customerSummary

  const fmtRp = (n: number) => `Rp ${(n || 0).toLocaleString('id-ID')}`
  const fmt = (d: string | null) => d ? new Date(d).toLocaleDateString('id-ID') : '-'

  // ── Payment handler ──────────────────────────────────────
  const handleOpenPayment = (inv: Invoice) => {
    setPaymentTarget(inv)
    setPaymentForm({ payment_date: new Date().toISOString().split('T')[0], amount: inv.total - (inv.paid_amount || 0), method: 'Transfer', reference: '', notes: '' })
    setPaymentFile(null)
    setPaymentDialogOpen(true)
  }

  const handleRecordPayment = async () => {
    if (!paymentTarget || paymentForm.amount <= 0) { setToast({ message: 'Amount harus > 0', type: 'error' }); return }
    setIsRecordingPayment(true)
    try {
      let proof_url = ''; let proof_name = ''
      if (paymentFile) {
        const uploaded = await invoiceAPI.uploadPaymentProof(paymentTarget.invoice_no, paymentFile)
        proof_url = uploaded.url; proof_name = uploaded.name
      }
      await invoiceAPI.recordPayment(paymentTarget, { ...paymentForm, proof_url, proof_name })
      setPaymentDialogOpen(false); setPaymentTarget(null); setPaymentFile(null)
      loadAll()
      setToast({ message: 'Payment recorded', type: 'success' })
    } catch (e: any) { setToast({ message: `Failed: ${e.message}`, type: 'error' }) }
    finally { setIsRecordingPayment(false) }
  }

  // ── Export ───────────────────────────────────────────────
  const handleExport = () => {
    const rows = filteredDetail.map((inv, i) => ({
      'NO': i+1, 'Invoice No': inv.invoice_no, 'Invoice Date': inv.invoice_date,
      'Due Date': inv.due_date || '', 'Customer': inv.customer_name,
      'Total': inv.total, 'Paid': inv.paid_amount || 0,
      'Outstanding': inv.total - (inv.paid_amount || 0),
      'Days Overdue': getDaysOverdue(inv.due_date),
      'Aging': getAgingBucket(inv.due_date),
      'Order No': inv.order_number,
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'AR')
    XLSX.writeFile(wb, `ar_${new Date().toISOString().split('T')[0]}.xlsx`)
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
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as any)} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-28">
            <option value="OPEN">Outstanding</option>
            <option value="CLOSED">Paid</option>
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
              <SearchBar value={searchQuery} onChange={v => { setSearchQuery(v); setCurrentPage(1) }} placeholder="Search Invoice No, Customer..." />
            </div>
            <select value={customerFilter} onChange={e => { setCustomerFilter(e.target.value); setCurrentPage(1) }} className="px-2 py-2 border border-gray-300 rounded-lg text-sm flex-shrink-0 w-40">
              <option value="all">All Customers</option>
              {uniqueCustomers.map(c => <option key={c} value={c}>{c}</option>)}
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
          {/* Grand total cards */}
          <div className="grid grid-cols-7 gap-3 p-4 flex-shrink-0 border-b">
            {[
              { label: 'Total Outstanding', value: grandOutstanding, color: 'text-blue-700' },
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

          {/* Search bar for summary */}
          <div className="px-4 py-2 border-b flex-shrink-0">
            <input type="text" value={summarySearch} onChange={e => setSummarySearch(e.target.value)}
              placeholder="Search customer..." className="w-64 px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          </div>

          {/* Customer summary table */}
          <div className="table-container flex-1">
            <table className="table table-fixed w-full">
              <thead>
                <tr>
                  <th className="w-7"></th>
                  <th className="w-48">CUSTOMER</th>
                  <th className="w-12 text-center">INV</th>
                  <th className="w-28 text-right">TOTAL INVOICED</th>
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
                    <tr key={row.customer_name} className="cursor-pointer hover:bg-gray-50" onClick={() => setExpandedCustomer(expandedCustomer === row.customer_name ? null : row.customer_name)}>
                      <td className="w-7 text-center text-gray-400 text-xs">{expandedCustomer === row.customer_name ? '▼' : '▶'}</td>
                      <td className="w-48 truncate text-xs font-medium" title={row.customer_name}>{row.customer_name}</td>
                      <td className="w-12 text-center text-xs">{row.invoice_count}</td>
                      <td className="w-28 text-right text-xs">{fmtRp(row.total_invoiced)}</td>
                      <td className="w-24 text-right text-xs text-green-700">{fmtRp(row.total_paid)}</td>
                      <td className="w-28 text-right text-xs font-semibold text-blue-700">{fmtRp(row.outstanding)}</td>
                      <td className="w-24 text-right text-xs text-green-600">{row.current > 0 ? fmtRp(row.current) : '-'}</td>
                      <td className="w-24 text-right text-xs text-yellow-700">{row.d1_30 > 0 ? fmtRp(row.d1_30) : '-'}</td>
                      <td className="w-24 text-right text-xs text-orange-700">{row.d31_60 > 0 ? fmtRp(row.d31_60) : '-'}</td>
                      <td className="w-24 text-right text-xs text-red-600">{row.d61_90 > 0 ? fmtRp(row.d61_90) : '-'}</td>
                      <td className="w-24 text-right text-xs font-semibold text-red-900">{row.d90plus > 0 ? fmtRp(row.d90plus) : '-'}</td>
                      <td className="w-20 text-xs">{fmt(row.oldest_due)}</td>
                    </tr>
                    {expandedCustomer === row.customer_name && allInvoices
                      .filter(inv => inv.customer_name === row.customer_name && (inv.total - (inv.paid_amount || 0)) > 0)
                      .map(inv => (
                        <tr key={inv.id} className="bg-blue-50 text-xs">
                          <td></td>
                          <td className="pl-4 text-blue-700 font-medium truncate" title={inv.invoice_no}>{inv.invoice_no}</td>
                          <td className="text-center text-gray-500">{fmt(inv.invoice_date)}</td>
                          <td className="text-right">{fmtRp(inv.total)}</td>
                          <td className="text-right text-green-700">{fmtRp(inv.paid_amount || 0)}</td>
                          <td className="text-right font-semibold text-blue-700">{fmtRp(inv.total - (inv.paid_amount || 0))}</td>
                          <td colSpan={4} className="text-center">
                            <span className={`px-1.5 py-0.5 rounded text-xs ${AGING_COLORS[getAgingBucket(inv.due_date)]}`}>
                              {getAgingBucket(inv.due_date) === 'current' ? 'Current' : `${getDaysOverdue(inv.due_date)}d overdue`}
                            </span>
                          </td>
                          <td className="text-xs">{fmt(inv.due_date)}</td>
                          <td className="text-center">
                            <button onClick={e => { e.stopPropagation(); handleOpenPayment(inv) }} className="px-2 py-0.5 bg-green-600 text-white rounded text-xs hover:bg-green-700">💰 Pay</button>
                          </td>
                        </tr>
                      ))}
                  </>
                ))}
                {filteredSummary.length === 0 && !isLoading && (
                  <tr><td colSpan={12} className="text-center py-8 text-gray-400">No outstanding AR</td></tr>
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
                <th className="w-36">INVOICE NO</th>
                <th className="w-20">INV DATE</th>
                <th className="w-20">DUE DATE</th>
                <th className="w-40">CUSTOMER</th>
                <th className="w-28">ORDER NO</th>
                <th className="w-24 text-right">TOTAL</th>
                <th className="w-24 text-right">PAID</th>
                <th className="w-24 text-right">OUTSTANDING</th>
                <th className="w-20">AGING</th>
                <th className="w-20">DAYS OVR</th>
                <th className="w-20">ACTION</th>
              </tr>
            </thead>
            <tbody>
              {pagedDetail.map((inv, idx) => {
                const outstanding = inv.total - (inv.paid_amount || 0)
                const bucket = getAgingBucket(inv.due_date)
                const daysOverdue = getDaysOverdue(inv.due_date)
                return (
                  <tr key={inv.id} className={daysOverdue > 60 ? 'bg-red-50' : daysOverdue > 30 ? 'bg-orange-50' : ''}>
                    <td className="w-7 text-xs">{startIndex + idx + 1}</td>
                    <td className="w-36 truncate text-xs font-medium text-blue-700" title={inv.invoice_no}>{inv.invoice_no}</td>
                    <td className="w-20 text-xs">{fmt(inv.invoice_date)}</td>
                    <td className="w-20 text-xs">{fmt(inv.due_date)}</td>
                    <td className="w-40 truncate text-xs font-medium" title={inv.customer_name}>{inv.customer_name}</td>
                    <td className="w-28 truncate text-xs" title={inv.order_number}>{inv.order_number || '-'}</td>
                    <td className="w-24 text-right text-xs">{fmtRp(inv.total)}</td>
                    <td className="w-24 text-right text-xs text-green-700">{fmtRp(inv.paid_amount || 0)}</td>
                    <td className="w-24 text-right text-xs font-semibold text-blue-700">{fmtRp(outstanding)}</td>
                    <td className="w-20"><span className={`px-1.5 py-0.5 rounded text-xs font-medium ${AGING_COLORS[bucket]}`}>{bucket === 'current' ? 'Current' : bucket}</span></td>
                    <td className="w-20 text-xs text-center">{daysOverdue > 0 ? <span className="text-red-600 font-medium">{daysOverdue}d</span> : <span className="text-green-600">-</span>}</td>
                    <td className="w-20">
                      <button onClick={() => handleOpenPayment(inv)} className="px-2 py-0.5 bg-green-600 text-white rounded text-xs hover:bg-green-700">💰 Pay</button>
                    </td>
                  </tr>
                )
              })}
              {pagedDetail.length === 0 && !isLoading && (
                <tr><td colSpan={12} className="text-center py-8 text-gray-400">No outstanding invoices</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Payment Dialog ───────────────────────────────── */}
      {paymentTarget && (
        <BaseDialog isOpen={paymentDialogOpen} title={`Record Payment — ${paymentTarget.invoice_no}`}
          onClose={() => { setPaymentDialogOpen(false); setPaymentTarget(null) }} maxWidth="max-w-lg"
          actions={<>
            <button onClick={() => { setPaymentDialogOpen(false); setPaymentTarget(null) }} className="btn btn-secondary">Cancel</button>
            <button onClick={handleRecordPayment} disabled={isRecordingPayment} className="btn btn-primary">{isRecordingPayment ? 'Saving...' : 'Record Payment'}</button>
          </>}
        >
          <div className="space-y-3">
            <div className="bg-gray-50 rounded-lg p-3 grid grid-cols-3 gap-3 text-xs">
              <div><span className="text-gray-500 block">Invoice Total</span><span className="font-semibold">{fmtRp(paymentTarget.total)}</span></div>
              <div><span className="text-gray-500 block">Paid So Far</span><span className="font-semibold text-green-700">{fmtRp(paymentTarget.paid_amount || 0)}</span></div>
              <div><span className="text-gray-500 block">Remaining</span><span className="font-semibold text-orange-600">{fmtRp(paymentTarget.total - (paymentTarget.paid_amount || 0))}</span></div>
            </div>
            {(paymentTarget.payments || []).length > 0 && (
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-gray-100"><tr><th className="px-2 py-1 text-left">Date</th><th className="px-2 py-1 text-left">Method</th><th className="px-2 py-1 text-right">Amount</th><th className="px-2 py-1 text-left">Proof</th></tr></thead>
                  <tbody>
                    {paymentTarget.payments.map((p, i) => (
                      <tr key={p.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="px-2 py-1">{new Date(p.payment_date).toLocaleDateString('id-ID')}</td>
                        <td className="px-2 py-1">{p.method}</td>
                        <td className="px-2 py-1 text-right font-medium text-green-700">{fmtRp(p.amount)}</td>
                        <td className="px-2 py-1">{p.proof_url ? <a href={p.proof_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">📎</a> : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t pt-3 grid grid-cols-2 gap-3">
              <div><label className="text-xs text-gray-500">Payment Date</label>
                <input type="date" value={paymentForm.payment_date} onChange={e => setPaymentForm(f => ({ ...f, payment_date: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div><label className="text-xs text-gray-500">Amount (Rp)</label>
                <input type="number" value={paymentForm.amount || ''} onChange={e => setPaymentForm(f => ({ ...f, amount: parseFloat(e.target.value) || 0 }))} className="w-full px-2 py-1 border rounded text-xs [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" /></div>
              <div><label className="text-xs text-gray-500">Method</label>
                <select value={paymentForm.method} onChange={e => setPaymentForm(f => ({ ...f, method: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs bg-white">
                  <option>Transfer</option><option>Cash</option><option>Giro</option><option>Cek</option><option>QRIS</option>
                </select></div>
              <div><label className="text-xs text-gray-500">Reference</label>
                <input type="text" value={paymentForm.reference} onChange={e => setPaymentForm(f => ({ ...f, reference: e.target.value }))} className="w-full px-2 py-1 border rounded text-xs" /></div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 block mb-1">Bukti Pembayaran</label>
                <input type="file" accept="*/*" onChange={e => setPaymentFile(e.target.files?.[0] || null)}
                  className="w-full text-xs file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-xs file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
                {paymentFile && <div className="mt-1 text-xs text-gray-500">📎 {paymentFile.name}</div>}
              </div>
            </div>
          </div>
        </BaseDialog>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </TableLayout>
  )
}
